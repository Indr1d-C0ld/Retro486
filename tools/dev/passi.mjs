// Retro486 - prove d'uso: passi eseguiti sulla macchina emulata (tasti, testo, mouse, attese, foto, audio).
// Usato da prova-windows.mjs e misura.mjs ("passi" in una variante, o COMANDI=file per una prova guidata).
//   ["tasti", [codici]]   codici di scansione XT premuti uno dopo l'altro (0x100 = prefisso E0, come in app/js/input.js);
//                         un codice [mod, tasto] tiene premuto mod (es. [[0x38, 0x21]] = Alt+F)
//   ["tieni", codice, s]  tiene premuto un tasto per s secondi (per camminare nei giochi)
//   ["scrivi", "DIR\n"]   lettere, cifre, spazio, punto; "\n" = Invio. Niente simboli: dipendono dalla tastiera
//                         italiana dell'ospite
//   ["mouse", dx, dy]     movimento relativo; ["clic", 1] tasto sinistro (2 destro)
//   ["attendi", s]  ["foto", "nome"]  ["audio", s] livello massimo dell'uscita audio in s secondi
//   ["pagina", "espressione"]  valutata nella pagina, es. "web86box.command('mouse_capture 1')": 86Box passa il mouse
//                         all'ospite solo con il puntatore catturato, che nella pagina si cattura con un clic
// Prova guidata: COMANDI=file. Dopo l'attesa lo script legge il file e ne esegue le righe nuove (un passo JSON per
// riga) finché trova ["fine"]; così chi guida guarda le foto e decide il passo successivo.
import fs from 'node:fs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const XT = { ' ': 0x39, '.': 0x34, '\n': 0x1c };
'QWERTYUIOP'.split('').forEach((l, i) => { XT[l] = 0x10 + i; });
'ASDFGHJKL'.split('').forEach((l, i) => { XT[l] = 0x1e + i; });
'ZXCVBNM'.split('').forEach((l, i) => { XT[l] = 0x2c + i; });
'1234567890'.split('').forEach((l, i) => { XT[l] = 0x02 + i; });

// js: valuta un'espressione nella pagina; foto(nome): screenshot; rms(): livello audio (o null); log(riga)
export function esecutore({ js, foto, rms = null, log = console.error }) {
  const premi1 = async (c) => { await js(`web86box.key(true, ${c})`); await sleep(90); await js(`web86box.key(false, ${c})`); await sleep(250); };
  const premi = async (c) => {
    if (!Array.isArray(c)) return premi1(c);
    await js(`web86box.key(true, ${c[0]})`); await sleep(120); await premi1(c[1]); await js(`web86box.key(false, ${c[0]})`); await sleep(250);
  };
  return async function passo([tipo, a, b]) {
    if (tipo === 'tasti') for (const c of a) await premi(c);
    else if (tipo === 'tieni') { await js(`web86box.key(true, ${a})`); await sleep(b * 1000); await js(`web86box.key(false, ${a})`); await sleep(250); }
    else if (tipo === 'scrivi') for (const ch of String(a).toUpperCase()) { if (XT[ch] === undefined) throw new Error(`carattere non previsto: ${ch}`); await premi1(XT[ch]); }
    else if (tipo === 'mouse') { for (let x = a, y = b; x || y;) { const dx = Math.max(-40, Math.min(40, x)), dy = Math.max(-40, Math.min(40, y)); await js(`web86box.mouseMove(${dx}, ${dy})`); x -= dx; y -= dy; await sleep(30); } await sleep(200); }
    else if (tipo === 'clic') { await js(`web86box.mouseButtons(${a || 1})`); await sleep(120); await js('web86box.mouseButtons(0)'); await sleep(300); }
    else if (tipo === 'pagina') log(`pagina: ${JSON.stringify(await js(a))}`);
    else if (tipo === 'attendi') await sleep(a * 1000);
    else if (tipo === 'foto') await foto(`passo-${a}`);
    else if (tipo === 'audio') {
      let m = 0; const t0 = Date.now();
      while (Date.now() - t0 < a * 1000) m = Math.max(m, rms ? await rms() : 0);
      log(`audio massimo ${m} in ${a} s`);
    } else throw new Error(`passo sconosciuto: ${tipo}`);
    log(`passo ${JSON.stringify([tipo, a, b].filter((x) => x !== undefined))}  velocità ${await js('web86box.speedPercent')}%`);
  };
}

// esegue v.passi, poi, se c'è COMANDI, le righe del file finché arriva ["fine"]
export async function eseguiPassi(passo, passi = [], comandi = process.env.COMANDI) {
  for (const p of passi) await passo(p);
  if (!comandi) return;
  if (!fs.existsSync(comandi)) fs.writeFileSync(comandi, '');
  let fatte = fs.readFileSync(comandi, 'utf8').split('\n').filter((r) => r.trim()).length; // le righe già presenti non contano
  console.error(`prova guidata: aggiungere passi in ${comandi} (["fine"] per chiudere)`);
  for (;;) {
    const righe = fs.readFileSync(comandi, 'utf8').split('\n').filter((r) => r.trim());
    for (; fatte < righe.length; fatte++) {
      let p; try { p = JSON.parse(righe[fatte]); } catch { console.error(`riga non valida: ${righe[fatte]}`); continue; }
      if (p[0] === 'fine') return;
      try { await passo(p); } catch (e) { console.error(`passo fallito: ${e.message}`); }
    }
    await sleep(500);
  }
}
