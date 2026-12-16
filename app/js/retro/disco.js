// Retro486 - l'hard disk C: a macchina spenta: lettura e modifica del file system
// FAT direttamente sull'immagine nello storage del browser.
//
// L'immagine viene letta tutta in memoria (258 MB) e modificata con fat.js, che segna i blocchi da
// 64 KB che tocca: si riscrivono solo quelli, senza una seconda copia dell'immagine per confronto.
// Prima di scrivere si controlla che il file non sia cambiato da quando è stato letto (un'altra
// scheda con il portale o con la macchina accesa): in quel caso si rifiuta invece di mescolare.

import * as storage from '../storage.js';
import { openImage, BLOCCO } from '../fat.js';
import { hddRel, segnaModificato } from './server.js';
import { adattaWindows } from './windows.js';
import { t } from './lingua.js';

async function handle(nome) {
  const root = await navigator.storage.getDirectory();
  let d = root;
  const parts = hddRel(nome).split('/');
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
  return d.getFileHandle(parts[parts.length - 1]);
}

const firma = (f) => `${f.size}:${f.lastModified}`;

export class Disco {
  static async apri(nome = 'c') {
    const f = await storage.getFile(hddRel(nome));
    const img = new Uint8Array(await f.arrayBuffer());
    return new Disco(nome, img, firma(f));
  }

  constructor(nome, img, letto = null) {
    this.nome = nome;
    this.img = img;
    this.letto = letto;
    this.vol = openImage(img);
    this.vol.sporchi = new Set();
  }

  blocchiModificati() {
    return [...this.vol.sporchi].sort((a, b) => a - b).map((b) => [b * BLOCCO, Math.min((b + 1) * BLOCCO, this.img.length)]);
  }

  get modificato() { return this.vol.sporchi.size > 0; }

  async salva() {
    const ranges = this.blocchiModificati();
    if (!ranges.length) return 0;
    const fh = await handle(this.nome);
    if (this.letto && firma(await fh.getFile()) !== this.letto) {
      throw new Error(t('l\'hard disk è stato cambiato da un\'altra scheda (o dalla macchina accesa) dopo che questa lo ha letto. Per non mescolare le due versioni non scrivo nulla: ricarica la pagina e rifai la modifica.'));
    }
    if (fh.createWritable) {
      // createWritable lavora su una copia temporanea del file, che sostituisce l'originale solo a close():
      // un errore a metà lascia il disco com'era.
      const w = await fh.createWritable({ keepExistingData: true });
      try {
        for (const [s, e] of ranges) await w.write({ type: 'write', position: s, data: this.img.subarray(s, e) });
        await w.close();
      } catch (e) {
        try { await w.abort(); } catch (e2) { /* già chiuso */ }
        if (e?.name === 'QuotaExceededError') throw new Error(t('spazio del browser esaurito: per salvare il disco serve una copia temporanea di {0} MB', Math.round(this.img.length / 1048576)));
        throw e;
      }
    } else {
      await storage.writeFile(hddRel(this.nome), new Blob([this.img]));
    }
    this.vol.sporchi.clear();
    this.letto = firma(await (await handle(this.nome)).getFile());
    segnaModificato();
    return ranges.length;
  }
}

// Comando di avvio di un gioco della libreria, eseguito da AUTOEXEC.BAT.
export function avvioBat(voce, profilo) {
  const dir = voce.cartella.replace(/^C:/i, '');
  const righe = ['@ECHO OFF', 'REM Scritto dal portale Retro486', 'C:', `CD ${dir}`];
  for (const r of voce.prima || []) righe.push(r);
  righe.push(voce.avvio);
  righe.push('CD \\');
  if (voce.spegni) righe.push('ECHO.', t('ECHO Puoi spegnere il computer.'));
  return righe.join('\r\n') + '\r\n';
}

const escRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Prepara il disco per l'accensione: AVVIO.BAT per un gioco, oppure niente.
export async function preparaAvvio({ voce = null, profilo = null, tastiera = 'it' } = {}) {
  const d = await Disco.apri();
  const v = d.vol;
  // Tastiera del DOS: la riga KEYB IT di AUTOEXEC.BAT resta o diventa un REM (americana). Solo la riga
  // scritta da crea-disco: una tastiera scelta a mano in AUTOEXEC.BAT non si tocca.
  if (v.exists('\\AUTOEXEC.BAT')) {
    const a = v.readText('\\AUTOEXEC.BAT');
    const re = /^(REM )?(LH C:\\DOS\\KEYB IT,437,C:\\DOS\\KEYBOARD\.SYS)[^\S\r\n]*$/mi;
    const b = a.replace(re, (m, rem, riga) => (tastiera === 'us' ? `REM ${riga}` : riga));
    if (b !== a) v.writeFile('\\AUTOEXEC.BAT', b);
  }
  const path = '\\RETRO486\\AVVIO.BAT';
  if (!v.exists('\\RETRO486')) v.mkdir('\\RETRO486');
  if (voce) {
    v.writeFile(path, avvioBat(voce, profilo));
    // driver audio del gioco in base alla scheda MIDI del profilo
    const scelta = voce.audio && (/^(mt32|cm32)/.test(profilo?.hw?.midi || '') ? voce.audio.mt32 : voce.audio.adlib); // un sintetizzatore General MIDI non suona le partiture per MT-32
    if (scelta) {
      const f = `${voce.cartella.replace(/^C:/i, '')}\\${scelta.file}`;
      if (v.exists(f)) {
        const t = v.readText(f);
        const re = new RegExp(`^([^\\S\\r\\n]*${escRe(scelta.chiave)}[^\\S\\r\\n]*=[^\\S\\r\\n]*)[^\\r\\n]*`, 'mi'); // non passa alla riga dopo se il valore è vuoto
        if (re.test(t)) v.writeFile(f, t.replace(re, `$1${scelta.valore}`));
      }
    }
  } else if (v.exists(path)) {
    v.remove(path);
  }
  // Windows 3.11, se c'è: driver video e audio secondo l'hardware con cui si accende
  if (profilo?.hw) { try { adattaWindows(v, profilo.hw, { tastiera }); } catch (e) { console.warn('[Retro486] SYSTEM.INI non adattato:', e.message); } }
  await d.salva();
}
