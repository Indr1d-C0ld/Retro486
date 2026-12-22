// Retro486 - il portale: un'interfaccia in stile BIOS/DOS attorno a 86Box.
//
//   SISTEMA     riassunto della macchina, accensione
//   CONFIGURA   profili hardware (scheda madre, CPU, RAM, video, audio, MIDI...)
//               e il dialogo completo delle impostazioni di 86Box
//   HARD DISK   esplora-disco del C: (FAT16) a macchina spenta
//   LIBRERIA    giochi e programmi installati, con avvio diretto
//   MEDIA       immagini di floppy e CD-ROM
//   MONITOR     il CRT emulato
//   MANUALI     guide, manuali e mappe dei giochi (manuali.js)
//
// La macchina accesa usa la finestra di Web86Box (menu, barra di stato, supporti)
// con il monitor CRT sovrapposto.

import { Emulator, State } from '../emulator.js';
import { Catalog } from '../catalog.js';
import { MainWindow } from '../mainwindow.js';
import { Ini } from '../ini.js';
import { openSettings } from '../settings.js';
import * as storage from '../storage.js';
import { h, dialog, messageBox, confirm, prompt, pickFiles, downloadBlob, progressDialog, formatSize } from '../ui.js';
import { decode437, encode437, sanitizeName, nomeValido, ATTR, openImage } from '../fat.js';
import * as P from './profili.js';
import * as S from './server.js';
import { Disco, preparaAvvio } from './disco.js';
import { readZip, writeZip } from '../zip.js';
import { Rumori } from './rumori.js';
import { adattaWindows, sceltePerHw } from './windows.js';
import { creaCrt, PARAMS, PRESETS, loadCrtSettings, saveCrtSettings } from './crt.js';
import { touchPrincipale, attivaTrackpad, creaTastiera } from './tocco.js';
import { pannelloManuali, apriManuali, haDocumenti } from './manuali.js';
import { t, lingua, locale, campo, impostaLingua, tastiera, impostaTastiera } from './lingua.js';

const root = document.getElementById('app');
const STATO = 'retro486.stato'; // { profilo, media: { a, b, cd }, scheda }
// Il sito è aperto a tutti: ognuno gioca con la sua copia dell'hard disk nel browser. Solo l'admin
// (Basic Auth di Apache su api/accedi.php e sulle scritture in api/) scrive sul server.
const RUOLO = 'retro486.ruolo'; // 'admin' | 'ospite'
const PROFILI_LOCALI = 'retro486.profili'; // i profili personali di un ospite
const leggiLocale = (k, predef) => { try { return JSON.parse(localStorage.getItem(k)) ?? predef; } catch (e) { return predef; } };
const scriviLocale = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privato */ } };

const app = {
  emu: null, catalog: null, srv: null, profili: [], stato: { profilo: 'dx33', media: {}, scheda: 'sistema' },
  disco: null, crt: loadCrtSettings(), admin: false,
};

function loadStato() {
  try { Object.assign(app.stato, JSON.parse(localStorage.getItem(STATO) || '{}')); } catch (e) { /* vuoto */ }
}
function saveStato() { try { localStorage.setItem(STATO, JSON.stringify(app.stato)); } catch (e) { /* privato */ } }

const profilo = () => app.profili.find((p) => p.id === app.stato.profilo) || app.profili[0];
const ora = () => new Date().toLocaleString(locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const esc = (s) => String(s ?? '');

// ---------------------------------------------------------------- avvio

function hasMemory64() {
  try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 5, 3, 1, 4, 1])); } catch (e) { return false; }
}

function schermataMessaggio(titolo, testo, { errore = false, barra = false, pulsanti = [] } = {}) {
  const bar = barra ? h('div.r-bar', null, h('div')) : null;
  root.replaceChildren(h('div.r-boot', null,
    h('div.r-box' + (errore ? '.r-err' : ''), null, h('div.r-box-title', null, titolo), h('pre', null, testo || ''), bar,
      pulsanti.length ? h('div.r-actions', { style: { marginTop: '16px' } }, ...pulsanti) : null)));
  pulsanti[0]?.focus();
  return bar?.firstChild;
}

// Aggiorna la schermata di accensione: testo e barra (frazione da 0 a 1, null = invariata).
function avanzamento(testo, frazione = null) {
  const pre = root.querySelector('.r-boot pre');
  if (pre && testo != null) pre.textContent = testo;
  const bar = root.querySelector('.r-boot .r-bar > div');
  if (bar && frazione != null) bar.style.width = `${Math.round(Math.max(0, Math.min(1, frazione)) * 100)}%`;
}

function waitFor(emu, type, pred = () => true) {
  return new Promise((resolve) => {
    const fn = (e) => { if (pred(e.detail)) { emu.removeEventListener(type, fn); resolve(e.detail); } };
    emu.addEventListener(type, fn);
  });
}

async function main() {
  loadStato();
  const problemi = [];
  if (!window.crossOriginIsolated) problemi.push(t('La pagina non è isolata (COOP/COEP): SharedArrayBuffer non è disponibile. Ricarica la pagina; se il problema resta, il server deve inviare le intestazioni Cross-Origin-Opener-Policy e Cross-Origin-Embedder-Policy.'));
  // la build a 32 bit non richiede memory64 (funziona anche in Safari)
  if (!storage.isSupported()) problemi.push(t('Questo browser non offre l\'Origin Private File System.'));
  if (problemi.length) { schermataMessaggio(t('RETRO486 NON PUO\' PARTIRE'), problemi.join('\n\n'), { errore: true }); return; }

  const bar = schermataMessaggio('RETRO486', t('Carico l\'emulatore 86Box (WebAssembly)...'), { barra: true });
  bar.style.width = '20%';
  await storage.requestPersistence();
  const [srv] = await Promise.all([S.stato()]);
  app.srv = srv;
  if (new URLSearchParams(location.search).has('admin')) { scriviLocale(RUOLO, 'admin'); history.replaceState(null, '', location.pathname); }
  // di serie: ospite sul sito pubblicato, admin nel server di sviluppo
  app.admin = leggiLocale(RUOLO, srv.sviluppo ? 'admin' : 'ospite') === 'admin' && !srv.offline;
  bar.style.width = '40%';

  const emu = new Emulator({ canvas: document.createElement('canvas') });
  app.emu = emu;
  window.retro486 = app;
  window.web86box = emu;
  emu.addEventListener('msgbox', (e) => {
    if (app.window) app.window.handleMsgbox(e.detail);
    else messageBox({ title: '86Box', text: e.detail.message, kind: 'warning' }).then(() => emu.msgboxReply(e.detail.id, 1));
  });
  const waiting = waitFor(emu, 'state', (s) => Number(s) === State.WAITING || Number(s) === State.ERROR);
  try { await emu.load(); } catch (e) { schermataMessaggio(t('ERRORE'), t('86Box non si carica:\n{0}', e?.message || e), { errore: true }); return; }
  bar.style.width = '70%';
  // Se 86Box tarda (scheda in secondo piano: il browser lo rallenta finché non la si guarda; macchina
  // molto carica) si avvisa e si continua ad aspettare: un errore vero arriva come stato ERROR.
  const avvisa = (pr, ms, testo) => {
    const tm = setTimeout(() => avanzamento(testo), ms);
    return pr.finally(() => clearTimeout(tm));
  };
  const lento = t('86Box ci mette più del solito. Se la scheda è in secondo piano, il browser lo rallenta: guardala e riparte. Altrimenti ricarica la pagina.');
  if (emu.state !== State.WAITING) {
    const st = await avvisa(waiting, 30000, lento);
    if (Number(st) === State.ERROR) {
      schermataMessaggio(t('ERRORE'), t('86Box non è partito{0}.\n{1}\n\nRicarica la pagina; se si ripete, prova un altro browser o libera memoria chiudendo altre schede.', '', (emu.log || []).slice(-6).join('\n')), { errore: true, pulsanti: [pulsante(t('Ricarica'), () => location.reload())] });
      return;
    }
  }
  const cat = waitFor(emu, 'catalog');
  emu.command('catalog');
  const catalogo = await avvisa(cat, 30000, lento);
  app.catalog = new Catalog(catalogo);
  bar.style.width = '100%';

  // per un ospite i profili salvati sul server valgono come predefiniti; i suoi restano nel browser
  app.profili = [...P.PREDEFINITI.map((p) => ({ ...p, predefinito: true })),
    ...(app.admin ? (srv.profili || []) : [...(srv.profili || []).map((p) => ({ ...p, predefinito: true })), ...leggiLocale(PROFILI_LOCALI, [])])];
  if (!app.profili.some((p) => p.id === app.stato.profilo)) app.stato.profilo = app.profili[0].id;

  if (new URLSearchParams(location.search).get('accendi')) {
    history.replaceState(null, '', location.pathname);
    const voce = app.stato.avvioVoce ? (srv.libreria || []).find((v) => v.id === app.stato.avvioVoce) : null;
    delete app.stato.avvioVoce; saveStato();
    await accendi({ voce });
    return;
  }
  portale();
}

// ---------------------------------------------------------------- struttura del portale

const SCHEDE = [
  ['sistema', t('SISTEMA'), 'F1', 'power'], ['configura', t('CONFIGURA'), 'F2', 'cpu'], ['disco', 'HARD DISK', 'F3', 'hdd'],
  ['libreria', t('LIBRERIA'), 'F4', 'library'], ['media', 'MEDIA', 'F5', 'floppy'], ['monitor', 'MONITOR', 'F6', 'crt'],
  ['manuali', t('MANUALI'), 'F7', 'manual'],
];

let orologioTimer = 0;
let sequenzaPannelli = 0;

function portale() {
  const tabs = h('nav.r-tabs');
  const corpo = h('main.r-body');
  const stato = h('div.r-status');
  const orologio = h('span.r-clock', null, ora());
  clearInterval(orologioTimer);
  orologioTimer = setInterval(() => { orologio.textContent = ora(); }, 15000);

  // Un pannello lento (HARD DISK che scarica o legge 258 MB) non sostituisce quello chiesto dopo.
  const mostra = async (id) => {
    const mio = ++sequenzaPannelli;
    app.stato.scheda = id; saveStato();
    tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    corpo.replaceChildren(h('div.r-loading', null, 'Attendere...'));
    let contenuto;
    try {
      contenuto = await PANNELLI[id]();
    } catch (e) {
      console.error(e);
      contenuto = h('div.r-box.r-err', null, h('div.r-box-title', null, t('ERRORE')), h('pre', null, messaggioErrore(e)),
        h('div.r-actions', null, pulsante(t('Riprova'), () => mostra(id))));
    }
    if (mio === sequenzaPannelli) corpo.replaceChildren(contenuto);
  };
  app.mostra = mostra;
  for (const [id, nome, f, ic] of SCHEDE) tabs.append(h('button', { type: 'button', dataset: { id }, onclick: () => mostra(id) }, pix(ic), h('span.k', null, f), ` ${nome}`));

  stato.append(
    h('span', null, h('span.k', null, 'F10'), t(' Accendi')),
    h('span', null, h('span.k', null, 'F1-F7'), t(' Sezioni')),
    h('span.r-grow', null, app.srv.offline ? t('Server non raggiungibile: modalità locale') : `${app.admin ? t('Server Balthasar collegato') : 'Retro486'} · ${app.srv.versione || ''}`),
    app.srv.offline ? null : app.admin
      ? h('button.r-mini', { type: 'button', title: t('Torna ospite in questa pagina. Il browser ricorda la password dell\'admin finché non lo chiudi: su un computer condiviso chiudi il browser.'), onclick: async () => {
        await messageBox({ title: 'Retro486', text: t('Il portale torna in modalità ospite. Il browser però ricorda la password dell\'admin finché non lo chiudi: su un computer non tuo chiudi tutte le finestre del browser.') });
        scriviLocale(RUOLO, 'ospite'); location.reload();
      } }, t('ADMIN · Esci'))
      : h('button.r-mini', { type: 'button', title: t('Accesso dell\'amministratore'), onclick: () => { location.href = 'api/accedi.php'; } }, t('Accedi')),
    h('button.r-mini', { type: 'button', title: lingua === 'it' ? 'Switch the portal to English' : 'Passa il portale in italiano', 'aria-label': lingua === 'it' ? 'English' : 'Italiano', onclick: () => impostaLingua(lingua === 'it' ? 'en' : 'it') }, lingua === 'it' ? 'EN' : 'IT'),
    orologio,
  );

  root.replaceChildren(h('div.r-screen', null,
    h('header.r-head', null,
      h('div.r-logo', null, h('img', { src: 'assets/pixel/logo-chip.png', alt: '', onerror: (e) => e.target.remove() }), h('span', null, 'RETRO', h('b', null, '486'))),
      h('div.r-sub', null, t('Laboratorio PC virtuale · 86Box · MS-DOS 6.22'))),
    tabs, corpo, stato));

  document.onkeydown = (e) => {
    if (app.window || e.target.closest?.('input,textarea,select,.dialog') || document.querySelector('.modal-backdrop')) return;
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return; // Ctrl+F5 resta al browser
    const voce = SCHEDE.find(([, , f]) => f === e.key);
    if (voce) { e.preventDefault(); mostra(voce[0]); }
    if (e.key === 'F10') { e.preventDefault(); accendi(); }
  };
  window.onbeforeunload = (e) => { if (app.disco?.modificato && !app.window) { e.preventDefault(); e.returnValue = ''; } };
  mostra(SCHEDE.some(([id]) => id === app.stato.scheda) ? app.stato.scheda : 'sistema');
}

function riquadro(titolo, ...contenuto) {
  return h('section.r-box', null, h('div.r-box-title', null, titolo), ...contenuto);
}

function pulsante(testo, onclick, cls = '') {
  return h(`button.r-btn${cls}`, { type: 'button', onclick }, testo);
}

// ---------------------------------------------------------------- SISTEMA

async function pannelloSistema() {
  const p = profilo();
  const righe = P.riassunto(app.catalog, p);
  const c = P.costo(p.hw.cpu_speed, p.hw.jit);
  const presente = await S.discoLocalePresente();
  const info = S.infoLocale();
  const disco = (app.srv.dischi || []).find((d) => d.nome === 'c');
  const discoStato = !presente ? (disco ? t('da scaricare dal server') : t('assente: nessuna immagine sul server'))
    : info?.modificato ? t('copia locale con modifiche non salvate sul server') : t('copia locale allineata');

  const ICONE_SPEC = { CPU: 'cpu', 'SCHEDA MADRE': 'bios', RAM: 'ram', VIDEO: 'video', AUDIO: 'sound', MIDI: 'midi', DISCHI: 'hdd' };
  const tab = h('table.r-spec', null, ...righe.map(([k, v]) => h('tr', null, h('th', null, pix(ICONE_SPEC[k]), t(k)), h('td', null, v))));
  const media = app.stato.media || {};
  const mhz = Math.floor(p.hw.cpu_speed / 1e6 + 0.01);
  return h('div', null,
    h('div.r-banner', null, h('img', { src: 'assets/pixel/banner.png', alt: '', onerror: (e) => e.target.parentNode.remove() })),
    h('div.r-grid', null,
      riquadro(t('SISTEMA · {0}', p.nome),
        touchPrincipale() ? h('p.r-warn', null, t('Dispositivo touch: Retro486 dà il meglio con tastiera e mouse. A PC acceso lo schermo fa da trackpad (tocco = clic, due dita = clic destro, tieni premuto = trascina) e il pulsante "Tastiera" apre i tasti del PC (Esc, F1-F10, frecce...) e la tastiera del tablet per le lettere.')) : null,
        tab,
        h('p.r-note', null, p.descrizione || ''),
        h('p', null, t('Velocità nel browser: '), h(`span.r-cost.c${c.livello}`, null, c.testo)),
        h('div.r-actions', null,
          pulsante([pix('power'), t('ACCENDI')], () => accendi(), '.r-big'),
          pulsante([pix('cpu'), t('Cambia configurazione')], () => app.mostra('configura')),
          pulsante([pix('library'), t('Libreria giochi')], () => app.mostra('libreria')))),
      h('div', null,
        h('div.r-case', null, casePixel(mhz, () => caseCss(p)),
          p.hw.midi && p.hw.midi !== 'none' ? h('div.r-periferica', null, h('img', { src: 'assets/pixel/mt32.png', alt: '', onerror: (e) => e.target.parentNode.remove() }), h('span', null, app.catalog.find('midi_out', p.hw.midi)?.n || 'MIDI')) : null),
        riquadro(t('UNITA\''),
          h('table.r-spec', null,
            h('tr', null, h('th', null, pix('hdd'), 'C:'), h('td', null, `${discoStato}${info?.server ? ` · server ${new Date(info.server * 1000).toLocaleString(locale)}` : ''}`)),
            h('tr', null, h('th', null, pix('floppy'), 'A:'), h('td', null, media.a || t('(vuoto)'))),
            h('tr', null, h('th', null, pix('floppy'), 'B:'), h('td', null, media.b || t('(vuoto)'))),
            h('tr', null, h('th', null, pix('cdrom'), 'D:'), h('td', null, p.hw.cdrom ? (media.cd || t('(vuoto)')) : t('(nessun lettore)')))),
          h('div.r-actions', null, pulsante([pix('floppy'), t('Supporti...')], () => app.mostra('media')), pulsante([pix('folder'), t('Esplora C:')], () => app.mostra('disco')))))));
}

// Icona pixel art del set (app/assets/pixel), sparisce se il file manca.
function pix(nome, cls = 'r-pix') {
  if (!nome) return null;
  return h(`img.${cls}`, { src: `assets/pixel/${nome}.png`, alt: '', draggable: false, onerror: (e) => e.target.remove() });
}

// Case pixel art con i MHz della CPU sul display a 7 segmenti
let caseInfo = null;
function casePixel(mhz, ripiego) {
  const box = h('div.r-case-pix');
  const img = h('img', { src: 'assets/pixel/case.png', alt: '', onerror: () => box.replaceWith(ripiego()) });
  const led = h('span.r-case-led', null, String(mhz).padStart(3, ' '));
  box.append(img, led);
  const posa = (m) => {
    const l = m?.case?.led;
    if (!l) { led.remove(); return; }
    Object.assign(led.style, { left: `${(l.x / m.case.width) * 100}%`, top: `${(l.y / m.case.height) * 100}%`, width: `${(l.w / m.case.width) * 100}%`, height: `${(l.h / m.case.height) * 100}%` });
  };
  if (caseInfo) posa(caseInfo);
  else fetch('assets/pixel/manifest.json').then((r) => r.json()).then((m) => { caseInfo = m; posa(m); }).catch(() => led.remove());
  return box;
}

// Case disegnato in CSS (finché non c'è l'immagine pixel art)
function caseCss(p) {
  return h('div.r-case-css', null,
    h('div.bay'), h('div.bay.small'),
    h('div.leds', null, h('span.led.on'), h('span.led.hdd'), h('span.mhz', null, String(Math.floor(p.hw.cpu_speed / 1e6 + 0.01)).padStart(3, ' '))),
    h('div.btns', null, h('span.turbo', null, 'TURBO'), h('span', null, 'RESET')),
    h('div.brand', null, '486'));
}

// ---------------------------------------------------------------- CONFIGURA

// I joystick più usati dai giochi DOS, in cima all'elenco di CONFIGURA (gli altri di 86Box seguono).
const JOYSTICK = [['2axis_2button', t('Joystick a 2 pulsanti')], ['2axis_4button', t('Joystick a 4 pulsanti')], ['gravis_gamepad', 'Gravis GamePad'],
  ['4button_gamepad', t('Gamepad a 4 pulsanti')], ['ch_flightstick_pro', 'CH Flightstick Pro'], ['thrustmaster_fcs', 'Thrustmaster FCS'], ['sidewinder_pad', 'Microsoft SideWinder Pad']];
function padCollegati() {
  const n = [...(navigator.getGamepads?.() || [])].filter(Boolean).length;
  return n ? (n === 1 ? t('1 pad collegato') : t('{0} pad collegati', n)) : t('premi un pulsante del pad');
}

async function pannelloConfigura() {
  const cat = app.catalog;
  const wrap = h('div.r-grid.r-grid-conf');
  const elenco = h('div.r-list');
  const form = h('div');

  const disegnaElenco = () => {
    const scegli = (p) => { app.stato.profilo = p.id; saveStato(); disegnaElenco(); disegnaForm(); elenco.querySelector('.r-item.on')?.focus(); };
    elenco.replaceChildren(...app.profili.map((p) => h('div.r-item' + (p.id === app.stato.profilo ? '.on' : ''), {
      tabindex: '0', role: 'option', 'aria-selected': p.id === app.stato.profilo ? 'true' : 'false',
      onclick: () => scegli(p),
      onkeydown: (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); scegli(p); }
        else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); (ev.key === 'ArrowDown' ? ev.target.nextElementSibling : ev.target.previousElementSibling)?.focus(); }
      },
    }, h('b', null, p.nome), h('small', null, ` ${p.anno || ''} · ${P.mhz(p.hw.cpu_speed)}${p.predefinito ? '' : t(' · personale')}`))));
  };

  const disegnaForm = () => {
    const p = profilo();
    const hw = { ...p.hw };
    // Un profilo con una scheda madre che questo 86Box non ha (catalogo cambiato): invece di rompere il
    // pannello si propone la scheda di serie, e il profilo resta correggibile.
    if (!cat.machine(hw.machine)) {
      form.replaceChildren(riquadro(t('CONFIGURA · {0}', p.nome),
        h('p.r-warn', null, t('La scheda madre "{0}" di questo profilo non c\'è in questa versione di 86Box.', hw.machine)),
        h('div.r-actions', null, pulsante(t('Usa la ASUS VL/I-486SV2GX4'), () => { hw.machine = 'vli486sv2g'; p.hw = { ...hw }; disegnaForm(); }))));
      return;
    }
    let extraTemp = null; // impostazioni avanzate non ancora salvate: restano a questo modulo, non al profilo
    const sel = (label, value, options, onchange, extra) => h('label.r-field', null, h('span', null, label),
      h('select', { onchange: (e) => onchange(e.target.value) }, ...options.map(([v, t]) => h('option', { value: v, selected: String(v) === String(value) }, t))), extra);
    const ridisegna = () => { modificato = true; disegnaCampi(); };
    let modificato = false;
    const campi = h('div.r-fields');
    const disegnaCampi = () => {
      const mm = cat.machine(hw.machine);
      const cpus = P.cpuChoices(cat, mm);
      if (!cpus.some((c) => c.family === hw.cpu_family && c.speed === hw.cpu_speed)) { hw.cpu_family = cpus[0]?.family; hw.cpu_speed = cpus[0]?.speed; }
      const rams = P.ramChoices(mm);
      if (!rams.includes(hw.ram)) hw.ram = rams.reduce((a, b) => (Math.abs(b - hw.ram) < Math.abs(a - hw.ram) ? b : a), rams[0]);
      const devs = (key) => cat.list(key, mm).map((d) => [d.i, d.n]);
      const c = P.costo(hw.cpu_speed, hw.jit);
      campi.replaceChildren(
        sel(t('Scheda madre'), hw.machine, P.machines486(cat).map((x) => [x.i, `${cat.machine_types[x.t]?.name?.replace(/^\[\d+\]\s*/, '') || ''} · ${x.n}`]), (v) => { hw.machine = v; ridisegna(); }),
        sel(t('Processore'), `${hw.cpu_family}|${hw.cpu_speed}`, cpus.map((x) => [`${x.family}|${x.speed}`, x.label]), (v) => { const [f, s] = v.split('|'); hw.cpu_family = f; hw.cpu_speed = Number(s); ridisegna(); },
          h(`span.r-cost.c${c.livello}`, null, c.testo)),
        h('label.r-field', null, h('span', null, t('Esecuzione')), h('label.r-check', null,
          h('input', { type: 'checkbox', checked: !!hw.jit, onchange: (e) => { hw.jit = e.target.checked; ridisegna(); } }),
          t(' Ricompilatore dinamico (JIT): più veloce dell\'interprete'))),
        sel(t('Memoria RAM'), hw.ram, rams.map((r) => [r, `${r} MB`]), (v) => { hw.ram = Number(v); ridisegna(); }),
        sel(t('Scheda video'), hw.video, [['internal', t('(integrata nella scheda madre)')], ...devs('video')], (v) => { hw.video = v; ridisegna(); }),
        sel(t('Scheda audio'), hw.sound, [['none', t('Nessuna')], ...devs('sound')], (v) => { hw.sound = v; ridisegna(); }),
        sel(t('Sintetizzatore MIDI'), hw.midi, cat.midi_out.filter((d) => d.a).map((d) => [d.i, d.i === 'none' ? t('Nessuno') : d.i === 'opl4-ml' ? 'General MIDI (Yamaha OPL4-ML, wavetable)' : d.n]), (v) => { hw.midi = v; if (v !== 'none' && hw.mpu === false && !/^sb16|^sbawe/.test(hw.sound)) hw.mpu = true; ridisegna(); }),
        h('label.r-field', null, h('span', null, t('Interfaccia MIDI')), h('label.r-check', null,
          h('input', { type: 'checkbox', checked: !!hw.mpu, onchange: (e) => { hw.mpu = e.target.checked; ridisegna(); } }),
          t(' Roland MPU-401 a 330h (modalità intelligente, per i giochi Sierra e MT-32)'))),
        sel('Mouse', hw.mouse, cat.mouse.filter((d) => d.a !== 0).map((d) => [d.i, d.n]), (v) => { hw.mouse = v; ridisegna(); }),
        sel('Joystick', hw.joystick || 'none', [['none', t('Nessuno')], ...JOYSTICK.filter(([i]) => cat.joysticks.some((j) => j.i === i)),
          ...cat.joysticks.filter((j) => j.i !== 'none' && !JOYSTICK.some(([i]) => i === j.i)).map((j) => [j.i, j.n])], (v) => { hw.joystick = v; ridisegna(); },
          h('span.r-cost.c0', { title: t('I pad compaiono al browser dopo la pressione di un pulsante') }, padCollegati())),
        sel('Floppy A:', hw.fdd_a, [['35_2hd', t('3½" 1,44 MB')], ['35_2dd', '3½" 720 KB'], ['525_2hd', t('5¼" 1,2 MB')], ['525_2dd', '5¼" 360 KB'], ['35_2ed', t('3½" 2,88 MB')]], (v) => { hw.fdd_a = v; ridisegna(); }),
        sel('Floppy B:', hw.fdd_b, [['none', t('Nessuno')], ['525_2hd', t('5¼" 1,2 MB')], ['35_2hd', t('3½" 1,44 MB')], ['525_2dd', '5¼" 360 KB']], (v) => { hw.fdd_b = v; ridisegna(); }),
        h('label.r-field', null, h('span', null, 'CD-ROM'), h('label.r-check', null,
          h('input', { type: 'checkbox', checked: !!hw.cdrom, onchange: (e) => { hw.cdrom = e.target.checked; ridisegna(); } }), t(' Lettore ATAPI sul canale IDE secondario (D:)'))),
      );
      const err = P.verifica(cat, hw);
      if (err.length) campi.append(h('p.r-warn', null, err.join(' · ')));
      if (mm.i !== 'vli486sv2g')
        campi.append(h('p.r-note', null, t('Primo avvio con questa scheda madre: entra nel SETUP del BIOS con CANC e imposta il disco C: (500 cilindri, 16 testine, 63 settori) o usa IDE HDD AUTO DETECTION.')));
    };
    disegnaCampi();

    const salva = async (comeNuovo) => {
      let target = p;
      if (p.predefinito || comeNuovo) {
        const nome = await prompt(t('Nome del nuovo profilo:'), comeNuovo ? t('{0} (copia)', p.nome) : t('{0} personalizzato', p.nome), { title: t('Salva profilo') });
        if (!nome) return;
        target = { ...p, id: `p${Date.now().toString(36)}`, nome, predefinito: false };
        app.profili.push(target);
      }
      target.hw = { ...hw };
      if (extraTemp) target.extra = extraTemp;
      app.stato.profilo = target.id; saveStato();
      await salvaProfiliServer();
      disegnaElenco(); disegnaForm();
    };

    const avanzate = async () => {
      const cfg = P.cfgPerProfilo(cat, { ...p, hw }, { hddPath: S.hddPath() });
      const res = await openSettings({ catalog: cat, ini: new Ini(cfg), vm: P.VM, files: null });
      if (!res) return;
      const nuovo = P.profiloDaCfg(cat, { ...p, hw }, res.toString());
      Object.assign(hw, nuovo.hw);
      extraTemp = nuovo.extra;
      modificato = true;
      disegnaCampi();
      messageBox({ title: 'Retro486', text: t('Impostazioni avanzate applicate al profilo. Salvalo per conservarle.') });
    };

    form.replaceChildren(riquadro(t('CONFIGURA · {0}', p.nome),
      h('p.r-note', null, p.descrizione || ''),
      campi,
      h('div.r-actions', null,
        pulsante(p.predefinito ? t('Salva come profilo personale') : t('Salva'), () => salva(false)),
        pulsante(t('Duplica'), () => salva(true)),
        pulsante(t('Impostazioni avanzate 86Box...'), avanzate),
        p.predefinito ? null : pulsante(t('Elimina'), async () => {
          if (!(await confirm(t('Eliminare il profilo "{0}"?', p.nome), { title: 'Retro486', yes: t('Elimina'), no: t('Annulla') }))) return;
          app.profili = app.profili.filter((x) => x !== p);
          app.stato.profilo = app.profili[0].id; saveStato();
          await salvaProfiliServer(); disegnaElenco(); disegnaForm();
        }, '.r-danger'),
        pulsante([pix('power'), t('Accendi con questa configurazione')], async () => {
          if (modificato && !(await confirm(t('Le modifiche non salvate valgono solo per questa accensione. Accendere?'), { title: 'Retro486', yes: t('Accendi'), no: t('Annulla') }))) return;
          accendi({ hwTemp: modificato ? { ...p, hw: { ...hw }, extra: extraTemp ?? p.extra } : null });
        }, '.r-big'))));
  };

  disegnaElenco(); disegnaForm();
  const sceltaTastiera = h('select', { 'aria-label': t('Tastiera del PC'), onchange: (e) => { impostaTastiera(e.target.value); } },
    h('option', { value: 'it', selected: tastiera() === 'it' }, t('Italiana (KEYB IT)')),
    h('option', { value: 'us', selected: tastiera() === 'us' }, t('Americana (US)')));
  wrap.append(h('div', null,
    riquadro(t('PROFILI'), elenco, h('p.r-note', null, app.admin ? t('I profili personali sono salvati sul server.') : t('I tuoi profili personali restano in questo browser.'))),
    riquadro(t('TASTIERA DEL PC'), h('label.r-field', null, h('span', null, t('Disposizione')), sceltaTastiera),
      h('p.r-note', null, t('Come MS-DOS e Windows 3.11 leggono i tasti: scegli quella della tua tastiera. Vale dalla prossima accensione.')))), form);
  return wrap;
}

async function salvaProfiliServer() {
  const personali = app.profili.filter((p) => !p.predefinito);
  if (!app.admin) { scriviLocale(PROFILI_LOCALI, personali); return; }
  try { await S.salvaProfili(personali); } catch (e) {
    messageBox({ title: 'Retro486', kind: 'warning', text: e.conflitto ? t('Profilo non salvato sul server: {0}', messaggioErrore(e)) : t('Profilo salvato solo in questa pagina: {0}', messaggioErrore(e)) });
  }
}

// ---------------------------------------------------------------- HARD DISK

const TESTO = /\.(BAT|SYS|TXT|INI|CFG|DOC|ME|LST|NFO|ASC|LOG|DIZ|1ST|BAS|C|H|PAS|ASM|INF)$/i;
const BINARIO = /\.(EXE|COM|DLL|DRV|OVL|OVR|BIN|DAT|386|VXD|FON|TTF|GRP|SAV|ZIP|ARJ|LZH)$/i;
// Un file si apre nell'editor solo se è testo: un programma salvato dall'editor sarebbe rovinato.
function eTesto(nome, bytes) {
  if (BINARIO.test(nome)) return false;
  const inizio = bytes.subarray(0, 4096);
  const pulito = inizio.every((b) => b === 9 || b === 10 || b === 12 || b === 13 || b === 26 || b >= 32);
  return pulito || (TESTO.test(nome) && !inizio.includes(0));
}

async function assicuraDisco() {
  if (await S.discoLocalePresente()) return true;
  const d = (app.srv.dischi || []).find((x) => x.nome === 'c');
  if (!d) { await messageBox({ title: 'Retro486', kind: 'warning', text: app.srv.offline ? t('Il server non risponde e questo browser non ha ancora un hard disk: riprova fra poco.') : t('Sul server non c\'è l\'hard disk di partenza.') + (app.admin ? t('\nPreparalo su Melchior con: node tools/crea-disco.mjs') : '') }); return false; }
  const pd = progressDialog('Hard disk C:', t('Scarico l\'hard disk dal server ({0})...', formatSize(d.byte)));
  try {
    await S.scaricaDisco(d, (done, tot, fase) => pd.update(tot ? done / tot : 0, fase === 'scarico' ? t('Scarico dal server: {0} di {1} (compresso)', formatSize(done), formatSize(tot)) : t('Scrivo nello storage del browser: {0}', formatSize(done))));
  } catch (e) {
    pd.close();
    await messageBox({ title: 'Hard disk C:', kind: 'error', text: t('Download dell\'hard disk non riuscito: {0}', messaggioErrore(e)) });
    return false;
  }
  pd.close();
  return true;
}

async function pannelloDisco() {
  if (!(await assicuraDisco())) return h('div');
  if (!app.disco) app.disco = await Disco.apri();
  const disco = app.disco;
  const v = disco.vol;
  let cwd = app.stato.cwd && v.exists(app.stato.cwd) ? app.stato.cwd : '\\';
  let selezione = null;
  const lista = h('div.r-files');
  const intestazione = h('div.r-path');
  const piede = h('div.r-note');
  const azioni = h('div.r-actions');
  const anteprima = h('div.r-preview');

  const join = (dir, n) => (dir === '\\' ? `\\${n}` : `${dir}\\${n}`);
  const attrs = (a) => `${a & ATTR.RO ? 'R' : '-'}${a & ATTR.HIDDEN ? 'H' : '-'}${a & ATTR.SYSTEM ? 'S' : '-'}${a & ATTR.ARCHIVE ? 'A' : '-'}`;
  const data = (d) => (d ? `${d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' })} ${d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}` : '');

  const aggiorna = () => {
    app.stato.cwd = cwd; saveStato();
    intestazione.textContent = `C:${cwd}`;
    const voci = v.list(cwd);
    const righe = [];
    if (cwd !== '\\') righe.push({ name: '..', isDir: true, su: true });
    righe.push(...voci);
    const testa = h('div.r-file.r-file-head', { role: 'row' }, h('span.n', null, t('NOME')), h('span.s', null, 'BYTE'), h('span.d', null, t('DATA')), h('span.a', null, 'ATTR'));
    lista.replaceChildren(testa, ...righe.map((e) => {
      // la riga ".." apre la cartella sopra, non si seleziona (niente Rinomina o Elimina sul genitore)
      const el = h('div.r-file' + (e.isDir ? '.dir' : '') + (selezione === e.name && !e.su ? '.on' : ''), {
        tabindex: '0', role: 'row',
        onclick: () => { if (e.su) return apri(e); selezione = e.name; aggiorna(); mostraAnteprima(e); lista.querySelector('.r-file.on')?.focus(); },
        ondblclick: () => { if (!e.su) apri(e); },
        onkeydown: (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); apri(e); }
          else if (ev.key === ' ' && !e.su) { ev.preventDefault(); selezione = e.name; aggiorna(); mostraAnteprima(e); lista.querySelector('.r-file.on')?.focus(); }
          else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); (ev.key === 'ArrowDown' ? el.nextElementSibling : el.previousElementSibling)?.focus(); }
        },
      },
      h('span.n', null, pix(e.su ? 'folder' : e.isDir ? 'folder' : /\.(EXE|COM|BAT)$/i.test(e.name) ? 'exe' : 'file', 'r-pix-s'), e.name),
      h('span.s', null, e.isDir ? (e.su ? '' : '<DIR>') : e.size.toLocaleString(locale)),
      h('span.d', null, data(e.mtime)),
      h('span.a', null, e.su ? '' : attrs(e.attr)));
      return el;
    }));
    const liberi = v.freeBytes;
    piede.textContent = t('{0} voci · liberi {1} di {2} · etichetta {3}{4}', voci.length, formatSize(liberi), formatSize(v.totalBytes), v.label, disco.modificato ? t(' · MODIFICHE NON SALVATE') : '');
    disegnaAzioni();
  };

  const apri = (e) => {
    if (e.su) { cwd = cwd.split('\\').slice(0, -1).join('\\') || '\\'; selezione = null; aggiorna(); anteprima.replaceChildren(); return; }
    if (e.isDir) { cwd = join(cwd, e.name); selezione = null; aggiorna(); anteprima.replaceChildren(); return; }
    if (e.size < 256 * 1024 && eTesto(e.name, v.readFile(join(cwd, e.name)))) modifica(join(cwd, e.name));
  };

  const mostraAnteprima = (e) => {
    if (e.isDir || e.su) { anteprima.replaceChildren(); return; }
    const p = join(cwd, e.name);
    const bytes = v.readFile(p);
    const testo = eTesto(e.name, bytes);
    anteprima.replaceChildren(h('div.r-box-title', null, e.name),
      testo ? h('pre.r-text', null, decode437(bytes.subarray(0, 8192)).replace(/\x1a.*$/s, ''))
        : h('pre.r-hex', null, hexdump(bytes.subarray(0, 512))));
  };

  const modifica = async (path) => {
    const prima = decode437(v.readFile(path)).replace(/\r\n/g, '\n').replace(/\x1a$/, '');
    const ta = h('textarea.r-editor', { spellcheck: 'false' }, prima);
    const ok = await dialog({ title: `EDIT · C:${path}`, className: 'r-dialog', width: 'min(900px, 96vw)', body: [ta],
      buttons: [{ label: t('Salva'), value: true, default: true }, { label: t('Annulla'), value: false }],
      primaDiChiudere: async () => ta.value === prima || confirm(t('Chiudere senza salvare le modifiche al file?'), { title: 'EDIT', yes: t('Chiudi'), no: t('Continua a modificare') }) });
    if (!ok || ta.value === prima) return; // niente modifiche: il file resta identico, byte per byte
    v.writeFile(path, encode437(ta.value.replace(/\n/g, '\r\n')), { attr: v.lookup(path).attr });
    aggiorna();
  };

  const disegnaAzioni = () => {
    const e = selezione ? v.lookup(join(cwd, selezione)) : null;
    azioni.replaceChildren(...[
      pulsante(t('Carica file qui...'), async () => {
        const files = await pickFiles({ multiple: true });
        await caricaFile(files);
      }),
      pulsante(t('Carica cartella...'), async () => {
        const input = h('input', { type: 'file', webkitdirectory: true, multiple: true, style: { display: 'none' } });
        input.onchange = () => caricaFile([...input.files], true);
        document.body.append(input); input.click(); setTimeout(() => input.remove(), 60000);
      }),
      pulsante(t('Nuova cartella'), async () => {
        const n = await prompt(t('Nome della cartella (8.3):'), '', { title: 'MD', validate: (x) => (nomeValido(x) ? null : t('Nome DOS: fino a 8 caratteri (lettere, cifre, _ - ! # $ % & ( ) @ ^ ~), più 3 di estensione; niente CON, NUL, COM1...')) });
        if (!n) return;
        try { v.mkdir(join(cwd, n)); } catch (er) { messageBox({ title: 'MD', kind: 'warning', text: messaggioErrore(er) }); }
        aggiorna();
      }),
      e && e.isDir ? pulsante(t('Apri'), () => apri(e)) : null,
      e && !e.isDir && e.size < 256 * 1024 && eTesto(e.name, v.readFile(join(cwd, selezione))) ? pulsante(t('Modifica'), () => modifica(join(cwd, selezione))) : null,
      e && !e.isDir ? pulsante(t('Scarica'), () => downloadBlob(new Blob([v.readFile(join(cwd, selezione))]), selezione)) : null,
      (e && e.isDir) || (!e && cwd !== '\\') ? pulsante(t('Scarica ZIP'), () => {
        const base = e ? join(cwd, selezione) : cwd;
        const file = [];
        const visita = (dir, rel) => { for (const x of v.list(dir)) { const p = join(dir, x.name); if (x.isDir) visita(p, `${rel}${x.name}/`); else file.push({ name: `${rel}${x.name}`, data: v.readFile(p), mtime: x.mtime }); } };
        const nome = base.split('\\').pop();
        visita(base, `${nome}/`);
        if (!file.length) return messageBox({ title: 'Retro486', text: t('La cartella è vuota.') });
        downloadBlob(writeZip(file), `${nome}.zip`);
      }) : null,
      e ? pulsante(t('Rinomina'), async () => {
        const n = await prompt(t('Nuovo nome:'), selezione, { title: t('REN'), validate: (x) => (nomeValido(x) ? null : t('Nome DOS: fino a 8 caratteri più 3 di estensione; niente spazi, ".", ".." o nomi come CON e NUL')) });
        if (!n) return;
        try { v.rename(join(cwd, selezione), n); selezione = n.toUpperCase(); } catch (er) { messageBox({ title: t('REN'), kind: 'warning', text: messaggioErrore(er) }); }
        aggiorna();
      }) : null,
      e ? pulsante(t('Elimina'), async () => {
        if (!(await confirm(`Eliminare ${e.isDir ? 'la cartella (con tutto il contenuto)' : 'il file'} C:${join(cwd, selezione)}?`, { title: t('DEL'), yes: t('Elimina'), no: t('Annulla') }))) return;
        try { v.remove(join(cwd, selezione), { recursive: true }); } catch (er) { messageBox({ title: t('DEL'), kind: 'warning', text: messaggioErrore(er) }); }
        selezione = null; anteprima.replaceChildren(); aggiorna();
      }, '.r-danger') : null,
      h('span.r-grow'),
      pulsante(t('Salva modifiche sul disco'), async () => {
        const pd = progressDialog('Hard disk C:', t('Scrivo le modifiche...'));
        let n;
        try { n = await disco.salva(); } catch (er) { pd.close(); messageBox({ title: 'Retro486', kind: 'error', text: t('Modifiche non scritte: {0}', messaggioErrore(er)) }); return; }
        pd.close();
        messageBox({ title: 'Retro486', text: n ? t('Hard disk aggiornato ({0} blocchi da 64 KB).', n) : t('Nessuna modifica da salvare.') });
        aggiorna();
      }, disco.modificato ? '.r-big' : ''),
      pulsante(t('Annulla modifiche'), async () => {
        if (disco.modificato && !(await confirm(t('Buttare tutte le modifiche non ancora scritte sul disco?'), { title: 'Retro486', yes: t('Butta'), no: t('Tienile') }))) return;
        app.disco = await Disco.apri(); app.mostra('disco');
      }),
    ].filter(Boolean));
  };

  const caricaFile = async (files, cartella = false) => {
    if (!files.length) return;
    const errori = [];
    const cartelle = new Map(); // "cartella DOS|nome originale" -> nome 8.3 scelto
    let n = 0;
    for (const f of files) {
      const rel = cartella ? (f.webkitRelativePath || f.name) : f.name;
      const parts = rel.split('/');
      let dir = cwd;
      try {
        for (const p of parts.slice(0, -1)) {
          const chiave = `${dir}|${p}`;
          let name = cartelle.get(chiave);
          if (!name) {
            const up = p.toUpperCase();
            const esistente = v.list(dir).find((x) => x.name === up);
            name = esistente?.isDir && nomeValido(up) ? up : sanitizeName(p, new Set(v.list(dir).map((x) => x.name)));
            cartelle.set(chiave, name);
          }
          if (!v.exists(join(dir, name))) v.mkdir(join(dir, name));
          dir = join(dir, name);
        }
        const taken = new Set(v.list(dir).map((x) => x.name));
        const up = parts[parts.length - 1].toUpperCase();
        // un nome già 8.3 resta (e sovrascrive il file omonimo); gli altri si accorciano
        const name = nomeValido(up) ? up : sanitizeName(up, taken);
        v.writeFile(join(dir, name), new Uint8Array(await f.arrayBuffer()), { when: new Date(f.lastModified) });
        n++;
      } catch (er) { errori.push(`${rel}: ${messaggioErrore(er)}`); }
    }
    aggiorna();
    messageBox({ title: 'COPY', kind: errori.length ? 'warning' : 'info', text: t('{0} file copiati in C:{1}.{2}\n\nPremi "Salva modifiche sul disco" per scriverli sull\'hard disk.', n, cwd, errori.length ? t('\n\nNon copiati:\n{0}', errori.slice(0, 12).join('\n')) : '') });
  };

  // Trascinare file o cartelle dal computer sull'elenco li copia nella cartella aperta.
  const daVoce = (voce, rel = '') => new Promise((res) => {
    if (voce.isFile) voce.file((f) => { Object.defineProperty(f, 'webkitRelativePath', { value: rel + f.name }); res([f]); }, () => res([]));
    else if (voce.isDirectory) {
      const r = voce.createReader(); const tutti = [];
      const leggi = () => r.readEntries(async (voci) => {
        if (!voci.length) return res((await Promise.all(tutti)).flat());
        for (const x of voci) tutti.push(daVoce(x, `${rel}${voce.name}/`));
        leggi();
      }, () => res([]));
      leggi();
    } else res([]);
  });
  lista.addEventListener('dragover', (ev) => { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; lista.classList.add('r-drop'); });
  lista.addEventListener('dragleave', () => lista.classList.remove('r-drop'));
  lista.addEventListener('drop', async (ev) => {
    ev.preventDefault(); lista.classList.remove('r-drop');
    const voci = [...(ev.dataTransfer.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
    const files = voci.length ? (await Promise.all(voci.map((x) => daVoce(x)))).flat() : [...ev.dataTransfer.files];
    await caricaFile(files, true);
  });

  aggiorna();
  const info = S.infoLocale();
  return h('div.r-grid.r-grid-disk', null,
    riquadro('HARD DISK C:', intestazione, lista, piede, azioni),
    h('div', null, anteprima,
      riquadro(app.admin ? 'SERVER' : t('IL TUO DISCO'),
        h('p.r-note', null, !app.admin
          ? t('Questo hard disk è tuo: giochi, salvataggi e file restano in questo browser e nessun altro li vede. Se cancelli i dati del sito li perdi: per tenerne una copia usa "Scarica l\'immagine".')
          : t('{0} Il disco salvato sul server è quello che scaricano tutti i nuovi visitatori.', info?.modificato ? t('La copia in questo browser ha modifiche che il server non ha.') : t('La copia in questo browser è allineata al server.'))),
        h('div.r-actions', null,
          !app.admin ? null : pulsante([pix('save'), t('Pubblica l\'hard disk sul server')], async () => {
            if (!(await confirm(t('Pubblicare questo hard disk sul server? Diventa il disco di partenza di tutti i nuovi visitatori (chi ha già il suo non lo riceve). Il disco di prima resta fra le copie di sicurezza.'), { title: 'Retro486', yes: t('Pubblica'), no: t('Annulla') }))) return;
            if (app.disco?.modificato && !(await confirm(t('Ci sono modifiche non ancora scritte sul disco: salvarle prima?'), { title: 'Retro486', yes: t('Sì'), no: 'No' }))) return;
            if (app.disco?.modificato) await app.disco.salva();
            const invia = async (forza) => {
              const pd = progressDialog(t('Salvataggio sul server'), t('Comprimo...'));
              try { await S.caricaDisco('c', (d, tot, f) => pd.update(tot ? d / tot : 0, f === 'invio' ? t('Invio: {0} di {1}', formatSize(d), formatSize(tot)) : t('Comprimo...')), { forza }); pd.close(); return true; }
              catch (er) {
                pd.close();
                if (er.conflitto && !forza) {
                  if (await confirm(t('Dopo che questo browser ha scaricato l\'hard disk, un altro dispositivo ne ha salvato una versione sul server. Salvando adesso quella versione viene sostituita (resta fra le copie di sicurezza del server).'), { title: 'Retro486', yes: t('Sostituisci'), no: t('Annulla') })) return invia(true);
                  return false;
                }
                messageBox({ title: 'Retro486', kind: 'error', text: t('Salvataggio non riuscito: {0}', messaggioErrore(er)) });
                return false;
              }
            };
            if (!(await invia(false))) return;
            app.srv = await S.stato(); app.mostra('disco');
          }),
          app.srv.offline ? null : pulsante(t('Riscarica dal server'), async () => {
            if (!(await confirm(app.admin ? t('Sostituire l\'hard disk di questo browser con quello del server? Le modifiche locali si perdono.') : t('Sostituire il tuo hard disk con quello del server? Giochi aggiunti, salvataggi e file di questo browser si perdono.'), { title: 'Retro486', yes: t('Sostituisci'), no: t('Annulla') }))) return;
            app.srv = await S.stato();
            const d = (app.srv.dischi || []).find((x) => x.nome === 'c');
            if (!d) return messageBox({ title: 'Retro486', kind: 'warning', text: t('Il server non risponde o non ha l\'hard disk: il tuo disco resta com\'è.') });
            const pd = progressDialog('Hard disk C:', t('Scarico dal server...'));
            // il disco di questo browser viene sostituito solo a download finito
            try { await S.scaricaDisco(d, (x, tot, f) => pd.update(tot ? x / tot : 0, f === 'scarico' ? t('Scarico: {0} di {1}', formatSize(x), formatSize(tot)) : t('Scrivo: {0}', formatSize(x)))); }
            catch (er) { pd.close(); messageBox({ title: 'Retro486', kind: 'error', text: t('Download non riuscito: il tuo disco resta com\'era.\n{0}', messaggioErrore(er)) }); return; }
            pd.close(); app.disco = null; app.mostra('disco');
          }, '.r-danger'),
          app.srv.fabbrica ? pulsante(t('Ripristina il disco di fabbrica'), async () => {
            if (!(await confirm(t('Riportare l\'hard disk di questo browser a com\'era appena preparato: solo MS-DOS e i giochi di serie? Quello che hai aggiunto dopo si perde in questo browser') + (app.admin ? t('; sul server resta l\'ultimo disco salvato finché non salvi di nuovo.') : '.'), { title: 'Retro486', yes: t('Ripristina'), no: t('Annulla') }))) return;
            const pd = progressDialog(t('Disco di fabbrica'), t('Scarico dal server...'));
            try { await S.scaricaDisco({ ...app.srv.fabbrica, nome: 'c' }, (d, tot, f) => pd.update(tot ? d / tot : 0, f === 'scarico' ? t('Scarico: {0} di {1}', formatSize(d), formatSize(tot)) : t('Scrivo: {0}', formatSize(d)))); S.segnaModificato(); }
            catch (er) { pd.close(); messageBox({ title: 'Retro486', kind: 'error', text: messaggioErrore(er) }); return; }
            pd.close(); app.disco = null; app.mostra('disco');
          }, '.r-danger') : null,
          pulsante(t('Scarica l\'immagine (.img)'), async () => downloadBlob(await storage.getFile(S.hddRel()), 'retro486-c.img')),
          pulsante(t('Carica un\'immagine (.img)...'), caricaImmagine)))));
}

// Rimette un hard disk scaricato prima con "Scarica l'immagine": deve avere la stessa misura del disco
// (la geometria della macchina è fissa) e un volume FAT leggibile; sostituisce il disco solo a fine copia.
async function caricaImmagine() {
  const [f] = await pickFiles({ accept: '.img,.ima,application/octet-stream' });
  if (!f) return;
  let attesa = (app.srv.dischi || []).find((x) => x.nome === 'c')?.byte || null;
  try { attesa = (await storage.getFile(S.hddRel())).size || attesa; } catch (e) { /* nessun disco locale */ }
  if (attesa && f.size !== attesa) return messageBox({ title: 'Hard disk C:', kind: 'warning', text: t('{0} misura {1}, l\'hard disk di Retro486 {2}: non è un\'immagine di questo disco.', f.name, formatSize(f.size), formatSize(attesa)) });
  try {
    const testa = new Uint8Array(await f.slice(0, 4 << 20).arrayBuffer());
    const v = openImage(testa);
    if (!v.list('\\').length) throw new Error(t('il disco è vuoto'));
  } catch (e) {
    return messageBox({ title: 'Hard disk C:', kind: 'warning', text: t('{0} non contiene un hard disk leggibile: {1}', f.name, messaggioErrore(e)) });
  }
  if (app.disco?.modificato && !(await confirm(t('L\'esplora-disco ha modifiche non scritte: andranno perse. Continuare?'), { title: 'Hard disk C:', yes: t('Continua'), no: t('Annulla') }))) return;
  if (!(await confirm(t('Sostituire l\'hard disk di questo browser con {0}? Quello attuale si perde (scaricane prima una copia se ti serve).', f.name), { title: 'Hard disk C:', yes: t('Sostituisci'), no: t('Annulla') }))) return;
  const pd = progressDialog('Hard disk C:', t('Copio l\'immagine nello storage del browser...'));
  try {
    await storage.writeStream(S.hddRel(), f.stream(), f.size, (fatti, tot) => pd.update(tot ? fatti / tot : 0, t('Copio: {0} di {1}', formatSize(fatti), formatSize(tot))));
  } catch (e) {
    pd.close();
    return messageBox({ title: 'Hard disk C:', kind: 'error', text: t('Copia non riuscita, il disco di prima resta: {0}', messaggioErrore(e)) });
  }
  pd.close();
  S.segnaModificato();
  app.disco = null;
  await messageBox({ title: 'Hard disk C:', text: t('Hard disk sostituito con {0}.', f.name) });
  app.mostra('disco');
}

function hexdump(b) {
  let s = '';
  for (let o = 0; o < b.length; o += 16) {
    const row = b.subarray(o, o + 16);
    s += `${o.toString(16).padStart(4, '0')}  ${[...row].map((x) => x.toString(16).padStart(2, '0')).join(' ').padEnd(48)}  ${decode437(row).replace(/[\x00-\x1f]/g, '.')}\n`;
  }
  return s;
}

// ---------------------------------------------------------------- LIBRERIA

async function pannelloLibreria() {
  const voci = app.srv.libreria || [];
  let installati = null;
  try {
    if (await S.discoLocalePresente()) {
      if (!app.disco) app.disco = await Disco.apri();
      installati = new Set(voci.filter((x) => app.disco.vol.exists(x.cartella.replace(/^C:/i, ''))).map((x) => x.id));
    }
  } catch (e) { console.warn(e); }

  const barra = !app.admin ? h('div') : h('div.r-actions', { style: { marginBottom: '24px' } },
    pulsante([pix('library'), t('Aggiungi un gioco...')], () => schedaGioco(), '.r-big'),
    h('span.r-note', null, t('Da un archivio ZIP con i file del gioco, o da una cartella già presente in C:\\GIOCHI.')));
  const carte = h('div.r-cards', null, ...voci.map((x) => {
    const consigliato = app.profili.find((p) => p.id === x.profilo);
    const inst = installati ? installati.has(x.id) : null;
    return h('article.r-card', null,
      h('div.r-card-cover', null, h('img', { src: x.copertina ? `dati/libreria/${x.copertina}` : 'assets/pixel/copertina.png', alt: '', onerror: (e) => e.target.replaceWith(h('span', null, x.titolo.slice(0, 1))) }), h('span.r-card-title', null, x.titolo)),
      h('div.r-card-body', null,
        h('h3', null, x.titolo), x.sottotitolo ? h('div.r-sub', null, campo(x, 'sottotitolo')) : null,
        h('div.r-meta', null, [x.editore, x.anno, campo(x, 'genere')].filter(Boolean).join(' · ')),
        h('p', null, campo(x, 'note') || ''),
        h('div.r-meta', null, `${x.cartella}\\${x.avvio}`, x.cd ? ` · CD: ${(app.srv.media || []).find((m) => m.file === x.cd)?.nome || x.cd}` : '', inst === false ? t(' · NON INSTALLATO su questo disco') : ''),
        // non installato su questo disco: dal pacchetto, se il server lo ha; altrimenti si spiega perché
        inst === false && !app.srv.pacchetti?.[x.id] ? h('p.r-note', null, t('Questo gioco è arrivato dopo che il browser ha scaricato il tuo hard disk. Per averlo: HARD DISK, "Riscarica dal server" (il disco torna quello del server: i tuoi file e salvataggi si perdono).')) : null,
        h('div.r-actions', null, ...(inst === false ? [
          app.srv.pacchetti?.[x.id] ? pulsante([pix('save'), t('Installa su C:')], () => installaGioco(x), '.r-big') : null,
        ] : [
          pulsante([pix('power'), t('Avvia')], () => accendi({ voce: x }), '.r-big'),
          consigliato && consigliato.id !== app.stato.profilo ? pulsante(t('Avvia con "{0}"', consigliato.nome), () => { app.stato.profilo = consigliato.id; saveStato(); accendi({ voce: x }); }) : null,
          pulsante(t('Apri cartella'), () => { app.stato.cwd = x.cartella.replace(/^C:/i, ''); saveStato(); app.mostra('disco'); }),
        ]),
          haDocumenti(app, x.id) ? pulsante([pix('manual'), t('Manuali')], () => { app.stato.manuale = x.id; app.mostra('manuali'); }) : null,
          x.utente && app.admin ? pulsante(t('Modifica'), () => schedaGioco(x)) : null,
          x.utente && app.admin ? pulsante(t('Rimuovi'), () => rimuoviGioco(x), '.r-danger') : null)));
  }));
  const cartaWin = cartaWindows();
  if (cartaWin) carte.prepend(cartaWin);
  return h('div', null, barra, voci.length || cartaWin ? carte : riquadro(t('LIBRERIA'), h('p', null, t('La libreria è vuota o il server non risponde.'))));
}

// ---- Windows 3.11: una voce a parte, facoltativa. Si installa da un pacchetto sul server
// (dati/pacchetti/windows311.zip, preparato con tools/win311/) e si avvia solo da qui o scrivendo WIN.
const WINDOWS = { id: 'windows311', titolo: 'Windows 3.11', sottotitolo: t('Microsoft Windows 3.11 in italiano'), editore: 'Microsoft', anno: 1993,
  genere: t('Sistema operativo'), cartella: 'C:\\WINDOWS', avvio: 'WIN', profilo: 'win31' };

function cartaWindows() {
  const v = app.disco?.vol;
  const installato = !!v && v.exists('\\WINDOWS\\WIN.COM');
  const pacchetto = app.srv.pacchetti?.windows311;
  if (!installato && !pacchetto) return null;
  const consigliato = app.profili.find((p) => p.id === WINDOWS.profilo);
  const s = sceltePerHw(profilo().hw);
  const conProfilo = t('Con il profilo attuale: {0}, {1}{2}.', s.svga ? t('Super VGA a 256 colori') : t('VGA a 16 colori (per i 256 colori serve una Tseng ET4000)'), s.sb ? t('audio Sound Blaster') : t('senza audio'), s.mpu ? t(', MIDI su MPU-401') : '');
  return h('article.r-card', null,
    h('div.r-card-cover', null, h('img', { src: 'assets/pixel/copertina.png', alt: '', onerror: (e) => e.target.replaceWith(h('span', null, 'W')) }), h('span.r-card-title', null, WINDOWS.titolo)),
    h('div.r-card-body', null,
      h('h3', null, WINDOWS.titolo), h('div.r-sub', null, WINDOWS.sottotitolo),
      h('div.r-meta', null, t('Microsoft · 1993 · Sistema operativo')),
      h('p', null, installato
        ? t('Program Manager, File Manager, Paint, Solitario e Prato fiorito. Facoltativo: il PC continua ad accendersi in MS-DOS, Windows parte solo da qui o scrivendo WIN. {0}', conProfilo)
        : t('Facoltativo: copia sull\'hard disk una installazione già pronta di Windows 3.11 (circa 9 MB in C:\\WINDOWS), con video a 256 colori e audio configurati. MS-DOS e i giochi restano come sono.')),
      h('div.r-meta', null, installato ? 'C:\\WINDOWS\\WIN.COM' : t('NON INSTALLATO su questo disco')),
      h('div.r-actions', null, ...(installato ? [
        pulsante([pix('power'), t('Avvia')], () => accendi({ voce: WINDOWS }), '.r-big'),
        consigliato && consigliato.id !== app.stato.profilo ? pulsante(t('Avvia con "{0}"', consigliato.nome), () => { app.stato.profilo = consigliato.id; saveStato(); accendi({ voce: WINDOWS }); }) : null,
        pulsante(t('Apri cartella'), () => { app.stato.cwd = '\\WINDOWS'; saveStato(); app.mostra('disco'); }),
        pulsante(t('Rimuovi da C:'), rimuoviWindows, '.r-danger'),
      ] : [pulsante([pix('save'), t('Installa su C:')], installaWindows, '.r-big')]).filter(Boolean))));
}

// Copia su C: un pacchetto del server (dati/pacchetti/<nome>.zip). Nello ZIP i percorsi partono
// dalla radice di C: (WINDOWS/..., GIOCHI/FTA2/...); `cartella` è quella che il pacchetto crea.
// Se qualcosa va storto la cartella si toglie e il disco resta com'era.
async function installaPacchetto({ nome, titolo, cartella, dopo = null, fatto }) {
  if (!(await assicuraDisco())) return;
  if (!app.disco) app.disco = await Disco.apri();
  const v = app.disco.vol;
  if (v.exists(cartella)) return messageBox({ title: titolo, kind: 'warning', text: t('C:{0} esiste già: rinominala o cancellala dal pannello HARD DISK prima di installare.', cartella) });
  const pd = progressDialog(titolo, t('Scarico il pacchetto dal server...'));
  try {
    const r = await fetch(`dati/pacchetti/${encodeURIComponent(nome)}.zip`, { cache: 'no-store' });
    if (!r.ok) throw new Error(t('pacchetto non disponibile (HTTP {0})', r.status));
    const voci = await readZip(await r.arrayBuffer());
    const file = voci.filter((f) => !f.dir);
    const byte = file.reduce((t, f) => t + f.size, 0);
    if (byte + file.length * v.clusterBytes > v.freeBytes) throw new Error(t('spazio insufficiente su C: servono {0}, liberi {1}', formatSize(byte), formatSize(v.freeBytes)));
    for (const [i, f] of file.entries()) {
      if (i % 8 === 0) pd.update(i / file.length, t('{0} ({1} di {2})', f.name, i + 1, file.length));
      const parti = f.name.split('/');
      v.mkdirp(`\\${parti.slice(0, -1).join('\\')}`);
      v.writeFile(`\\${parti.join('\\')}`, await f.read(), f.mtime ? { when: f.mtime } : {});
    }
    for (const d of voci.filter((f) => f.dir)) v.mkdirp(`\\${d.name.split('/').filter(Boolean).join('\\')}`); // cartelle vuote
    dopo?.(v);
    pd.update(1, t('Scrivo sul disco...'));
    await app.disco.salva();
  } catch (e) {
    try { if (v.exists(cartella)) v.remove(cartella, { recursive: true }); await app.disco.salva(); } catch (e2) { console.warn(e2); }
    pd.close();
    return messageBox({ title: titolo, kind: 'error', text: t('Installazione non riuscita: {0}', messaggioErrore(e)) });
  }
  pd.close();
  await messageBox({ title: titolo, text: `${fatto}${app.admin ? t(' Per ritrovarlo dagli altri dispositivi salva il disco sul server dal pannello HARD DISK.') : ''}` });
  app.mostra('libreria');
}

function installaWindows() {
  const win = app.profili.find((p) => p.id === WINDOWS.profilo);
  return installaPacchetto({ nome: 'windows311', titolo: 'Windows 3.11', cartella: '\\WINDOWS',
    dopo: (v) => { if (win) adattaWindows(v, win.hw); },
    fatto: t('Windows 3.11 è in C:\\WINDOWS, sull\'hard disk di questo browser.') });
}

// Un gioco arrivato dopo che questo browser ha scaricato il disco: si copia dal suo pacchetto,
// senza toccare il resto del disco e i salvataggi.
function installaGioco(x) {
  return installaPacchetto({ nome: x.id, titolo: x.titolo, cartella: x.cartella.replace(/^C:/i, ''),
    fatto: t('{0} è in {1}, sull\'hard disk di questo browser.', x.titolo, x.cartella) });
}

async function rimuoviWindows() {
  if (!(await confirm(t('Cancellare C:\\WINDOWS con tutto il contenuto, compresi i documenti e i programmi che ci hai messo dentro?'), { title: 'Windows 3.11', yes: t('Cancella'), no: t('Annulla') }))) return;
  app.disco.vol.remove('\\WINDOWS', { recursive: true });
  await app.disco.salva();
  app.mostra('libreria');
}

// Le voci aggiunte dal portale stanno sul server in dati/libreria-utente.json.
async function salvaLibreria() {
  await S.salvaLibreriaUtente((app.srv.libreria || []).filter((x) => x.utente));
}

// Nomi 8.3 per un albero di file con nomi qualsiasi: { 'DIR\\FILE.EXT': voce dello ZIP }.
function albero83(file) {
  const dirs = new Map(); // percorso originale -> { nome83, presi }
  dirs.set('', { p: '', presi: new Set() });
  const out = {};
  for (const f of file) {
    const parti = f.rel.split('/').filter(Boolean);
    let chiave = '';
    for (const [i, seg] of parti.entries()) {
      const d = dirs.get(chiave);
      const ultima = i === parti.length - 1;
      const sotto = `${chiave}/${seg}`;
      const cartella = !ultima || f.dir;
      if (cartella && dirs.has(sotto)) { chiave = sotto; continue; }
      const n = sanitizeName(seg, d.presi);
      d.presi.add(n);
      const p = d.p ? `${d.p}\\${n}` : n;
      if (cartella) { dirs.set(sotto, { p, presi: new Set() }); chiave = sotto; }
      if (ultima) out[p] = f;
    }
  }
  return out;
}

// Aggiunge un gioco (da un archivio ZIP o da una cartella già presente su C:) o ne modifica la scheda.
async function schedaGioco(voce = null) {
  if (!(await assicuraDisco())) return;
  if (!app.disco) app.disco = await Disco.apri();
  const v = app.disco.vol;
  const nuovo = !voce;
  let zip = null;          // { nome, file: [{ rel, size, read }] }
  let copertina = null;    // File
  let copiato = false;     // i file dello ZIP sono già su C: (se il server poi non risponde si riprova senza ricopiare)
  const campo = (val = '', attr = {}) => h('input', { type: 'text', value: val ?? '', ...attr });
  const titolo = campo(voce?.titolo, { maxLength: 80 });
  const sottotitolo = campo(voce?.sottotitolo, { maxLength: 160 });
  const editore = campo(voce?.editore, { maxLength: 60 });
  const anno = h('input', { type: 'number', min: 1975, max: 2100, value: voce?.anno ?? '' });
  const genere = campo(voce?.genere, { maxLength: 40 });
  const cartella = campo(voce ? voce.cartella.replace(/^C:\\GIOCHI\\/i, '') : '', { maxLength: nuovo ? 8 : 80, style: { textTransform: 'uppercase' }, disabled: !nuovo });
  const avvio = h('select');
  const argomenti = campo(voce ? voce.avvio.split(' ').slice(1).join(' ') : '', { maxLength: 60, placeholder: t('(facoltativi)') });
  const profiloSel = h('select', null, h('option', { value: '' }, t('(quello selezionato)')), ...app.profili.map((p) => h('option', { value: p.id, selected: voce?.profilo === p.id }, p.nome)));
  const note = h('textarea', { rows: 3, maxLength: 600, style: { width: '100%' } }, voce?.note || '');
  const statoZip = h('span.muted', null, nuovo ? t('nessun archivio: userò una cartella già presente in C:\\GIOCHI') : '');
  const statoCop = h('span.muted', null, voce?.copertina ? voce.copertina : t('copertina predefinita'));
  const errore = h('div', { style: { color: '#c00000', minHeight: '1.3em' } });

  const eseguibili = () => {
    let nomi = [];
    // programmi in cima alla cartella e, se non ce ne sono, anche un livello sotto (GIOCO\\BIN\\GIOCO.EXE)
    if (zip) {
      const tutti = Object.entries(albero83(zip.file)).filter(([, e]) => !e.dir).map(([n]) => n);
      nomi = tutti.filter((n) => !n.includes('\\'));
      if (!nomi.some((n) => /\.(EXE|COM|BAT)$/.test(n))) nomi = tutti.filter((n) => n.split('\\').length === 2);
    }
    else { const d = `\\GIOCHI\\${cartella.value.toUpperCase()}`; if (cartella.value && v.exists(d)) nomi = v.list(d).filter((e) => !e.isDir).map((e) => e.name); }
    nomi = nomi.filter((n) => /\.(EXE|COM|BAT)$/.test(n));
    const ultimo = (n) => n.split('\\').pop();
    const peso = (n) => (/^(SETUP|INSTALL|CONFIG|SETSOUND|SOUND|README|UNINSTAL)/.test(n) ? 2 : /\.BAT$/.test(n) ? 1 : 0);
    nomi.sort((a, b) => peso(ultimo(a)) - peso(ultimo(b)) || a.localeCompare(b));
    const attuale = voce?.avvio.split(' ')[0] || avvio.value;
    avvio.replaceChildren(...nomi.map((n) => h('option', { value: n, selected: n === attuale }, n)));
  };
  cartella.addEventListener('input', eseguibili);

  const scegliZip = async () => {
    const [f] = await pickFiles({ accept: '.zip,application/zip' });
    if (!f) return;
    try {
      // __MACOSX/ e .DS_Store sono scarti degli archivi fatti su Mac
      let file = readZip(await f.arrayBuffer()).map((e) => ({ ...e, rel: e.name }))
        .filter((e) => !/(^|\/)(__MACOSX\/|\.DS_Store$)/.test(e.rel));
      // una sola cartella in cima all'archivio: si entra dentro
      const cime = new Set(file.map((e) => e.rel.split('/')[0]));
      if (cime.size === 1 && file.every((e) => e.rel.includes('/'))) file = file.map((e) => ({ ...e, rel: e.rel.slice(e.rel.indexOf('/') + 1) })).filter((e) => e.rel);
      if (!file.some((e) => !e.dir)) throw new Error(t('archivio vuoto'));
      zip = { nome: f.name, file };
      const byte = file.reduce((a, e) => a + e.size, 0);
      statoZip.textContent = t('{0}: {1} file, {2} (liberi su C: {3})', f.name, file.filter((e) => !e.dir).length, formatSize(byte), formatSize(v.freeBytes));
      const base = f.name.replace(/\.zip$/i, '');
      if (!cartella.value) cartella.value = base.toUpperCase().normalize('NFD').replace(/[^A-Z0-9_-]/g, '').slice(0, 8) || 'GIOCO';
      if (!titolo.value) titolo.value = base.replace(/[_.]+/g, ' ');
      errore.textContent = '';
      eseguibili();
    } catch (e) { zip = null; errore.textContent = t('Archivio non leggibile: {0}', messaggioErrore(e)); }
  };
  const scegliCopertina = async () => {
    const [f] = await pickFiles({ accept: 'image/png,image/jpeg,image/webp,image/gif' });
    if (!f) return;
    if (f.size > 2 << 20) { errore.textContent = t('Copertina oltre 2 MB'); return; }
    copertina = f; statoCop.textContent = f.name;
  };
  eseguibili();

  const riga = (et, ...el) => [h('label', null, et), h('div.span2', null, ...el)];
  const conferma = async () => {
    errore.textContent = '';
    const dir = cartella.value.toUpperCase();
    if (!titolo.value.trim()) { errore.textContent = t('Manca il titolo'); return false; }
    if (nuovo && !/^[A-Z0-9_-]{1,8}$/.test(dir)) { errore.textContent = t('Cartella: da 1 a 8 lettere, cifre, _ o -'); return false; }
    // una scheda esistente tiene la sua cartella (anche una sottocartella, C:\\GIOCHI\\GIOCO\\BIN)
    const percorso = nuovo ? `\\GIOCHI\\${dir}` : voce.cartella.replace(/^C:/i, '');
    // un programma in una sottocartella: la voce parte da lì (CD BIN, poi GIOCO.EXE)
    const sotto = nuovo && avvio.value.includes('\\') ? `\\${avvio.value.split('\\')[0]}` : '';
    const programma = avvio.value.split('\\').pop();
    if (nuovo && zip && !copiato && v.exists(percorso)) { errore.textContent = t('C:{0} esiste già: scegli un altro nome di cartella', percorso); return false; }
    if (nuovo && !zip && !v.exists(percorso)) { errore.textContent = t('C:{0} non esiste: scegli un archivio ZIP o una cartella presente', percorso); return false; }
    if (!avvio.value) { errore.textContent = t('Nessun programma (.EXE, .COM, .BAT) nella cartella del gioco'); return false; }
    if (!/^[ -~]*$/.test(argomenti.value)) { errore.textContent = t('Argomenti: solo caratteri ASCII'); return false; }
    const x = voce || { id: `u${Date.now().toString(36)}`, utente: true };
    if (nuovo && zip && !copiato) {
      const byte = zip.file.reduce((a, e) => a + e.size, 0);
      if (byte + zip.file.length * v.clusterBytes > v.freeBytes) { errore.textContent = t('Spazio insufficiente su C: servono {0}, liberi {1}', formatSize(byte), formatSize(v.freeBytes)); return false; }
      const pd = progressDialog('Retro486', t('Copio il gioco sull\'hard disk...'));
      try {
        const tree = albero83(zip.file);
        const nomi = Object.keys(tree);
        v.mkdirp(percorso);
        for (const [i, n] of nomi.entries()) {
          pd.update(i / nomi.length, t('{0} ({1} di {2})', n, i + 1, nomi.length));
          const e = tree[n], parti = n.split('\\');
          if (e.dir) { v.mkdirp(`${percorso}\\${n}`); continue; }
          if (parti.length > 1) v.mkdirp(`${percorso}\\${parti.slice(0, -1).join('\\')}`);
          v.writeFile(`${percorso}\\${n}`, await e.read(), e.mtime ? { when: e.mtime } : {});
        }
        pd.update(1, t('Scrivo sul disco...'));
        await app.disco.salva();
        copiato = true; cartella.disabled = true;
      } catch (e) {
        try { if (v.exists(percorso)) v.remove(percorso, { recursive: true }); await app.disco.salva(); } catch (e2) { console.warn(e2); }
        errore.textContent = t('Copia non riuscita: {0}', messaggioErrore(e));
        return false;
      } finally { pd.close(); }
    }
    const primaX = voce ? { ...voce } : null; // per tornare indietro se il server rifiuta la modifica
    Object.assign(x, { titolo: titolo.value.trim(), sottotitolo: sottotitolo.value.trim(), editore: editore.value.trim(), genere: genere.value.trim(),
      anno: Number(anno.value) || undefined, cartella: `C:${percorso}${sotto}`, avvio: `${programma}${argomenti.value.trim() ? ` ${argomenti.value.trim()}` : ''}`,
      profilo: profiloSel.value || undefined, note: note.value.trim() });
    for (const k of Object.keys(x)) if (x[k] === '' || x[k] === undefined) delete x[k];
    try {
      if (copertina) x.copertina = (await S.caricaCopertina(x.id, copertina)).file;
      if (nuovo) app.srv.libreria = [...(app.srv.libreria || []), x];
      await salvaLibreria();
    } catch (e) {
      if (nuovo) app.srv.libreria = (app.srv.libreria || []).filter((y) => y !== x);
      else if (primaX) { for (const k of Object.keys(x)) delete x[k]; Object.assign(x, primaX); }
      errore.textContent = t('Il server non ha salvato la scheda: {0}', messaggioErrore(e));
      return false;
    }
    return true;
  };

  const ok = await dialog({
    title: nuovo ? t('Aggiungi un gioco alla libreria') : t('Scheda di {0}', voce.titolo),
    width: '640px',
    body: [h('div.form', null,
      ...(nuovo ? riga(t('Archivio ZIP:'), h('button.btn', { type: 'button', onclick: scegliZip }, t('Scegli...')), ' ', statoZip) : []),
      ...riga(t('Titolo:'), titolo), ...riga(t('Sottotitolo:'), sottotitolo),
      ...riga(t('Editore:'), editore), ...riga(t('Anno:'), anno), ...riga(t('Genere:'), genere),
      ...riga(t('Cartella in C:\\GIOCHI:'), cartella), ...riga(t('Programma:'), avvio), ...riga(t('Argomenti:'), argomenti),
      ...riga(t('Profilo consigliato:'), profiloSel),
      ...riga(t('Copertina:'), h('button.btn', { type: 'button', onclick: scegliCopertina }, t('Scegli...')), ' ', statoCop),
      ...riga(t('Note:'), note)), errore],
    buttons: [{ label: nuovo ? t('Aggiungi') : t('Salva'), default: true, value: true, onClick: conferma }, { label: t('Annulla'), value: false }],
  });
  if (!ok) return;
  if (nuovo && zip) await messageBox({ title: 'Retro486', text: t('Gioco copiato sull\'hard disk di questo browser. Per ritrovarlo dagli altri dispositivi salva il disco sul server dal pannello HARD DISK.') });
  app.mostra('libreria');
}

async function rimuoviGioco(x) {
  const dir = x.cartella.replace(/^C:/i, '');
  const scelta = await dialog({
    title: 'Retro486',
    body: h('p', null, t('Togliere "{0}" dalla libreria? Si possono cancellare anche i file in {1}.', x.titolo, x.cartella)),
    buttons: [{ label: t('Solo dalla libreria'), value: 'voce', default: true }, { label: t('Anche i file'), value: 'file' }, { label: t('Annulla'), value: null }],
  });
  if (!scelta) return;
  const prima = app.srv.libreria;
  app.srv.libreria = prima.filter((y) => y !== x);
  try { await salvaLibreria(); } catch (e) {
    app.srv.libreria = prima;
    return messageBox({ title: 'Retro486', kind: 'warning', text: t('Il server non ha salvato la libreria: {0}', messaggioErrore(e)) });
  }
  if (scelta === 'file' && /^\\GIOCHI\\[^\\]+$/i.test(dir) && await S.discoLocalePresente()) {
    if (!app.disco) app.disco = await Disco.apri();
    if (app.disco.vol.exists(dir)) { app.disco.vol.remove(dir, { recursive: true }); await app.disco.salva(); }
  }
  app.mostra('libreria');
}

// ---------------------------------------------------------------- MEDIA

async function pannelloMedia() {
  const media = app.srv.media || [];
  const st = app.stato.media || (app.stato.media = {});
  const p = profilo();
  const unita = [['a', 'Floppy A:', /floppy/], ['b', 'Floppy B:', /floppy/], ['cd', 'CD-ROM D:', /cdrom/]];
  const box = h('div.r-grid');
  const elenco = h('div.r-files.r-media');
  const tabella = h('table.r-spec');
  const nome = (f) => (f ? (media.find((m) => m.file === f)?.nome || t('{0} (non più sul server: all\'accensione resta vuoto)', f)) : t('(vuoto)'));
  const disegna = () => {
    elenco.replaceChildren(...media.map((m) => h('div.r-file', null,
      h('span.n', null, m.nome), h('span.s', null, formatSize(m.byte)), h('span.d', null, m.tipo === 'cdrom' ? 'CD' : 'FLOPPY'),
      h('span.a', null, ...unita.filter(([, , re]) => re.test(m.tipo)).filter(([k]) => k !== 'b' || p.hw.fdd_b !== 'none').filter(([k]) => k !== 'cd' || p.hw.cdrom)
        .map(([k, n]) => h('button.r-mini' + (st[k] === m.file ? '.on' : ''), { type: 'button', 'aria-pressed': st[k] === m.file ? 'true' : 'false', onclick: () => {
          st[k] = st[k] === m.file ? null : m.file;
          // la stessa immagine in A: e B: la aprirebbero due unità insieme
          if (st[k] && (k === 'a' || k === 'b')) { const altra = k === 'a' ? 'b' : 'a'; if (st[altra] === m.file) st[altra] = null; }
          saveStato(); disegna();
        } }, n.split(' ')[1]))))));
    tabella.replaceChildren(...unita.map(([k, n]) => h('tr', null, h('th', null, n), h('td', null, nome(st[k])))));
  };
  disegna();
  box.append(
    riquadro(t('SUPPORTI SUL SERVER'), h('p.r-note', null, t('Scegli cosa inserire nelle unità all\'accensione. A macchina accesa si cambiano dal menu Media.')), elenco),
    riquadro(t('UNITA\''), tabella,
      h('p.r-note', null, t('Floppy di MS-DOS 6.22: per reinstallare il sistema o usare FDISK e FORMAT. Windows 3.11: l\'ISO va inserito nel CD-ROM, poi D:\\SETUP da DOS.')),
      h('div.r-actions', null, pulsante(t('Svuota tutte'), () => { app.stato.media = {}; saveStato(); app.mostra('media'); }))));
  return box;
}

// ---------------------------------------------------------------- MONITOR

async function pannelloMonitor() {
  const s = app.crt;
  const prova = document.createElement('canvas');
  prova.width = 640; prova.height = 400;
  disegnaProva(prova);
  const crt = creaCrt(prova, s);
  const vista = h('div.r-crt-preview.r-monitor-frame', null, crt.ok ? crt.canvas : h('div.r-crt-wrap', null, prova, h('div.crt-css')));
  const draw = () => { crt.set(app.crt); crt.draw(); };
  let raf = 0;
  const loop = () => { if (!vista.isConnected) { crt.distruggi?.(); return; } draw(); raf = requestAnimationFrame(loop); };
  setTimeout(loop, 0);

  const sliders = h('div.r-fields');
  const gruppi = {};
  // "Personalizzato" c'è sempre (non sceglibile): dopo una regolazione il menu lo mostra, e scegliere di
  // nuovo il modello di prima è un cambio vero
  const presets = h('select', { 'aria-label': t('Modello di monitor'), onchange: (e) => { app.crt = { preset: e.target.value, ...PRESETS.vga14, ...PRESETS[e.target.value] }; saveCrtSettings(app.crt); app.mostra('monitor'); } },
    ...Object.entries(PRESETS).map(([id, p]) => h('option', { value: id, selected: s.preset === id }, p.nome)),
    h('option', { value: 'personale', selected: s.preset === 'personale', disabled: true }, t('Personalizzato')));
  for (const [k, label, min, max, step, g] of PARAMS) {
    const val = h('span.r-val', null, String(s[k]));
    const inp = h('input', { type: 'range', min, max, step, value: s[k], 'aria-label': label, oninput: (e) => { app.crt[k] = Number(e.target.value); app.crt.preset = 'personale'; presets.value = 'personale'; val.textContent = e.target.value; saveCrtSettings(app.crt); } });
    (gruppi[g] ||= []).push(h('label.r-field', null, h('span', null, label), inp, val));
  }
  for (const [g, els] of Object.entries(gruppi)) sliders.append(h('div.r-group', null, g.toUpperCase()), ...els);

  return h('div.r-grid', null,
    riquadro(t('MONITOR CRT'), h('label.r-field', null, h('span', null, t('Modello')), presets), vista,
      h('p.r-note', null, crt.software ? t('Questo browser non ha WebGL (accelerazione GPU): il CRT usa il motore Canvas 2D, con le stesse regolazioni e la curvatura approssimata. In Chrome, Edge o Firefox con GPU si usa lo shader WebGL2.') : t('Shader WebGL2: lo stesso della macchina accesa.'))),
    riquadro(t('REGOLAZIONI'), sliders));
}

function disegnaProva(c) {
  const g = c.getContext('2d');
  const pal = ['#000000', '#0000AA', '#00AA00', '#00AAAA', '#AA0000', '#AA00AA', '#AA5500', '#AAAAAA', '#555555', '#5555FF', '#55FF55', '#55FFFF', '#FF5555', '#FF55FF', '#FFFF55', '#FFFFFF'];
  g.fillStyle = '#0000AA'; g.fillRect(0, 0, 640, 400);
  pal.forEach((col, i) => { g.fillStyle = col; g.fillRect(20 + i * 37.5, 250, 37.5, 60); });
  g.font = '16px "Retro486 VGA", monospace';
  g.fillStyle = '#FFFF55';
  g.fillText('C:\\>MEM', 24, 40);
  g.fillStyle = '#AAAAAA';
  ['Memoria convenzionale   640K', 'Memoria estesa (XMS)  15.360K', 'MS-DOS è residente nell\'area di memoria alta.', 'C:\\GIOCHI\\LARRY3>SIERRA'].forEach((t, i) => g.fillText(t, 24, 72 + i * 20));
  g.strokeStyle = '#FFFFFF';
  for (let x = 20; x < 620; x += 40) { g.beginPath(); g.moveTo(x, 330); g.lineTo(x, 380); g.stroke(); }
  g.fillStyle = '#55FFFF'; g.fillText('████ ▓▓▓▓ ▒▒▒▒ ░░░░  Retro486', 24, 226);
}

const PANNELLI = { sistema: pannelloSistema, configura: pannelloConfigura, disco: pannelloDisco, libreria: pannelloLibreria, media: pannelloMedia, monitor: pannelloMonitor, manuali: () => pannelloManuali(app) };

// ---------------------------------------------------------------- accensione

let accensioneInCorso = false;

// Accende il PC. Un secondo F10 o un doppio clic durante l'accensione non fanno nulla; un errore
// porta a una schermata con il motivo e il ritorno al portale, mai a un'attesa senza fine.
async function accendi(opzioni = {}) {
  if (accensioneInCorso) return;
  accensioneInCorso = true;
  document.onkeydown = null;
  try {
    await accendiDavvero(opzioni);
  } catch (e) {
    console.error('[Retro486] accensione:', e);
    accensioneInCorso = false;
    schermataMessaggio(t('ACCENSIONE NON RIUSCITA'), t('{0}\n\nIl disco di questo browser non è stato toccato.', messaggioErrore(e)), {
      errore: true, pulsanti: [pulsante(t('Torna al portale'), () => portale())] });
  }
}

// Gli errori di fat.js e del server sono in italiano (fat.js serve anche agli strumenti): in inglese si
// traducono i pezzi noti.
const ERRORI_FAT = [
  [/^Spazio insufficiente per /, 'Not enough space for '], [/^Disco pieno/, 'Disk full'], [/^Directory principale piena/, 'Root directory full'],
  [/^Nome non valido per MS-DOS \(8\.3\)/, 'Not a valid MS-DOS (8.3) name'], [/^Nome riservato a un dispositivo del DOS/, 'Name reserved for a DOS device'],
  [/^Esiste già una directory con questo nome/, 'A directory with this name already exists'], [/^Esiste già un file con questo nome/, 'A file with this name already exists'],
  [/^Esiste già/, 'Already exists'], [/^Directory non vuota/, 'Directory not empty'], [/^File inesistente/, 'File not found'],
  [/^Inesistente/, 'Not found'], [/^Directory inesistente/, 'Directory not found'], [/^Percorso inesistente/, 'Path not found'],
  [/^Nessuno spazio contiguo abbastanza grande/, 'No contiguous space large enough'], [/^Catena FAT circolare/, 'Circular FAT chain'],
];
function inLingua(msg) {
  if (lingua !== 'en') return msg;
  for (const [re, en] of ERRORI_FAT) if (re.test(msg)) return msg.replace(re, en);
  return msg;
}

// Un errore in parole: quelli noti con una spiegazione, gli altri con il loro testo, senza stack.
function messaggioErrore(e) {
  const msg = String(e?.message || e || t('errore sconosciuto'));
  if (e?.name === 'QuotaExceededError' || /quota/i.test(msg)) return t('Lo spazio che il browser concede a questo sito è finito. Libera spazio (per esempio cancellando i dati di altri siti) e riprova.');
  if (/Spazio insufficiente|Disco pieno|Directory principale piena/.test(msg)) return t('L\'hard disk C: è pieno: {0}.\nLibera spazio dal pannello HARD DISK e riprova.', inLingua(msg));
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return t('La connessione con il server si è interrotta. Riprova fra poco.');
  return inLingua(msg);
}

async function accendiDavvero({ voce = null, hwTemp = null } = {}) {
  const emu = app.emu;
  if (emu.state !== State.WAITING) {
    // 86Box si avvia una sola volta per pagina: ricarico e riparto.
    app.stato.avvioVoce = voce?.id || null; saveStato();
    location.href = `${location.pathname}?accendi=1`;
    return;
  }
  const p = hwTemp || profilo();
  const errs = P.verifica(app.catalog, p.hw);
  if (errs.length) { await messageBox({ title: 'Retro486', kind: 'warning', text: t('Configurazione non valida:\n{0}', errs.join('\n')) }); accensioneInCorso = false; portale(); return; }
  if (!(await assicuraDisco())) { accensioneInCorso = false; portale(); return; }

  const titolo = `${p.nome}\n${voce ? t('Avvio di {0}...', voce.titolo) : t('Avvio di MS-DOS...')}`;
  schermataMessaggio(t('ACCENSIONE'), titolo, { barra: true });
  avanzamento(null, 0.05);
  if (app.disco?.modificato) {
    const scelta = await messageBox({ title: 'Retro486', kind: 'question', text: t('L\'esplora-disco ha modifiche non ancora scritte sull\'hard disk. Scriverle prima di accendere?'),
      buttons: [{ label: t('Scrivi'), value: 'scrivi', default: true }, { label: t('Scarta'), value: 'scarta' }, { label: t('Annulla'), value: 'annulla' }] });
    if (scelta === 'scrivi') await app.disco.salva();
    else if (scelta !== 'scarta') { accensioneInCorso = false; portale(); return; }
  }
  app.disco = null;
  await preparaAvvio({ voce, profilo: p, tastiera: tastiera() });
  S.segnaModificato(); // da qui scrive la macchina: la copia locale non si può più dire allineata al server
  avanzamento(null, 0.15);
  await S.preparaNvr(p.hw.machine, app.srv);
  avanzamento(null, 0.2);

  // supporti; un gioco della libreria con un CD suo (voce.cd) lo inserisce da sé nel lettore
  const media = { ...(app.stato.media || {}) };
  if (voce?.cd) {
    if (!p.hw.cdrom) {
      const conCd = [app.profili.find((x) => x.id === voce.profilo), ...app.profili].find((x) => x?.hw?.cdrom);
      const scelta = await messageBox({ title: 'Retro486', kind: 'warning', text: t('{0} legge i dati dal CD, ma il profilo "{1}" non ha il lettore CD-ROM: senza CD il gioco non parte.', voce.titolo, p.nome),
        buttons: [conCd ? { label: t('Avvia con "{0}"', conCd.nome), value: 'cambia', default: true } : null, { label: t('Avvia lo stesso'), value: 'avvia' }, { label: t('Annulla'), value: 'annulla', default: !conCd }].filter(Boolean) });
      if (scelta === 'cambia') { app.stato.profilo = conCd.id; saveStato(); accensioneInCorso = false; return accendi({ voce }); }
      if (scelta !== 'avvia') { accensioneInCorso = false; portale(); return; }
    } else if (!(app.srv.media || []).some((x) => x.file === voce.cd)) await messageBox({ title: 'Retro486', kind: 'warning', text: t('Il CD di {0} ({1}) non è {2}.', voce.titolo, voce.cd, app.srv.offline ? t('raggiungibile: il server non risponde e questo browser non lo ha ancora scaricato') : t('sul server')) });
    else media.cd = voce.cd;
  }
  const m = (k) => (app.srv.media || []).find((x) => x.file === media[k]);
  const percorsi = {};
  for (const k of ['a', 'b', 'cd']) {
    if (!m(k)) continue;
    if (k === 'b' && p.hw.fdd_b === 'none') continue;
    if (k === 'cd' && !p.hw.cdrom) continue;
    const sup = m(k);
    for (;;) {
      try {
        // la prima volta il supporto si scarica (un CD anche 300 MB): si vede quanto manca
        percorsi[k] = await S.preparaMedia(sup, (fatti, tot) => avanzamento(
          t('{0}\n\nScarico {1}: {2}{3}\nSolo la prima volta: poi resta in questo browser.', titolo, sup.nome, formatSize(fatti), tot ? ` di ${formatSize(tot)}` : ''),
          0.2 + 0.75 * (tot ? fatti / tot : 0)));
        break;
      } catch (e) {
        console.warn(e);
        const scelta = await messageBox({ title: 'Retro486', kind: 'warning',
          text: t('Non riesco a preparare {0}:\n{1}', sup.nome, messaggioErrore(e)),
          buttons: [{ label: t('Riprova'), value: 'riprova', default: true }, { label: t('Accendi senza'), value: 'senza' }, { label: t('Torna al portale'), value: 'esci' }] });
        if (scelta === 'riprova') continue;
        if (scelta === 'senza') break;
        accensioneInCorso = false; portale(); return;
      }
    }
    avanzamento(titolo, null);
  }
  avanzamento(null, 0.98);
  let cfg = P.cfgPerProfilo(app.catalog, p, { hddPath: S.hddPath(), cdromImage: percorsi.cd || '' });
  const ini = new Ini(cfg);
  if (percorsi.a) ini.set('Floppy and CD-ROM drives', 'fdd_01_fn', percorsi.a);
  if (percorsi.b) ini.set('Floppy and CD-ROM drives', 'fdd_02_fn', percorsi.b);
  cfg = ini.toString();
  await storage.writeFile(`vms/${P.VM}/86box.cfg`, cfg);
  macchina(p, voce);
}

function macchina(p, voce) {
  document.onkeydown = null;
  let rumori = null;
  let tastiera = null;
  const host = h('div.r-machine-host');
  // dopo un clic su una casella o un pulsante della barra la tastiera torna al PC emulato
  const alPc = () => app.window?.canvas?.focus();
  const barra = h('div.r-machine-bar', { onchange: alPc, onclick: (e) => { if (e.target.closest('label')) setTimeout(alPc, 0); } },
    h('span.r-logo.small', null, 'RETRO', h('b', null, '486')),
    h('span.r-machine-title', null, `${p.nome}${voce ? ` · ${voce.titolo}` : ''}`),
    h('span.r-grow'),
    h('label.r-check', { title: t('Ventola, hard disk, floppy e CD-ROM') }, h('input', { type: 'checkbox', checked: !!app.stato.rumori, onchange: (e) => { app.stato.rumori = e.target.checked; saveStato(); rumori.imposta({ attivo: e.target.checked }); } }), t(' Rumori')),
    h('label.r-check.r-solo', { title: t('Nasconde menu e barre di 86Box: resta solo lo schermo') }, h('input', { type: 'checkbox', checked: !!app.stato.soloSchermo, onchange: (e) => { app.stato.soloSchermo = e.target.checked; saveStato(); host.classList.toggle('solo', e.target.checked); } }), t(' Solo schermo')),
    h('label.r-check', null, h('input', { type: 'checkbox', checked: app.crt.enabled !== false, onchange: (e) => { app.crt.enabled = e.target.checked; saveCrtSettings(app.crt); applicaCrt(); } }), ' CRT'),
    touchPrincipale() ? pulsante(t('Tastiera'), () => tastiera?.mostra(!tastiera.visibile)) : null,
    pulsante(t('Manuali'), async () => { await apriManuali(app, voce?.id); alPc(); }),
    pulsante(t('Schermo intero'), () => { app.window.fullscreen(); alPc(); }),
    pulsante(t('Torna al portale'), async () => {
      if (!(await confirm(t('Spegnere il PC e tornare al portale? Il disco resta come lo ha lasciato MS-DOS: meglio uscire dai programmi prima.'), { title: 'Retro486', yes: t('Spegni'), no: t('Annulla') }))) return;
      app.emu.command('power_off');
      // se 86Box non risponde (bloccato) la pagina si ricarica comunque
      setTimeout(() => { location.href = location.pathname; }, 8000);
    }));
  const bezel = h('div.r-bezel.r-monitor-frame', null, host);
  // il monitor resta 4:3 qualunque sia la finestra: il palco lo centra e gli dà la misura (vedi .r-stage)
  const palco = h('div.r-stage', null, bezel);
  tastiera = touchPrincipale() ? creaTastiera(app.emu) : null;
  root.replaceChildren(h('div.r-machine', null, barra, palco, tastiera?.el));

  const win = new MainWindow({
    root: host, emu: app.emu, vm: P.VM, catalog: app.catalog,
    onExit: () => { location.href = location.pathname; },
  });
  app.window = win;
  // su uno schermo piccolo (telefono, tablet in verticale) menu e barre di 86Box toglierebbero spazio
  // al monitor: solo schermo per questa accensione, senza cambiare la preferenza salvata
  const piccolo = Math.min(innerWidth, innerHeight) < 600;
  host.classList.toggle('solo', !!app.stato.soloSchermo || piccolo);
  if (piccolo && !app.stato.soloSchermo) { const c = barra.querySelector('.r-solo input'); if (c) c.checked = true; }
  if (touchPrincipale()) attivaTrackpad(win, app.emu);
  rumori = new Rumori(app.emu, win, { volume: app.stato.rumoriVolume ?? 0.5 });
  if (app.stato.rumori) rumori.accendi();

  // monitor CRT sovrapposto al canvas di 86Box
  const crt = creaCrt(win.canvas, app.crt);
  // senza WebGL: scanline e vignettatura in CSS sopra il canvas originale
  const velo = h('div.crt-css', { hidden: true });
  win.screen.append(crt.canvas, velo);
  const posiziona = () => {
    const c = win.canvas;
    const box = { left: `${c.offsetLeft}px`, top: `${c.offsetTop}px`, width: `${c.offsetWidth}px`, height: `${c.offsetHeight}px` };
    Object.assign(crt.canvas.style, box);
    Object.assign(velo.style, box);
    crt.draw();
  };
  const applicaCrt = () => {
    const vuole = app.crt.enabled !== false;
    const on = crt.ok && vuole;
    crt.set(app.crt);
    crt.canvas.hidden = !on;
    velo.hidden = !(vuole && !crt.ok);
    win.canvas.style.opacity = on ? '0' : '1';
    win.canvas.style.borderRadius = vuole && !crt.ok ? '12px' : '';
    posiziona();
  };
  // altezza di menu, barra strumenti e barra di stato di 86Box: serve al CSS perché lo schermo, non la finestra, sia 4:3
  const cromo = () => { const c = host.clientHeight - win.screen.clientHeight; if (c >= 0) palco.style.setProperty('--cromo', `${c}px`); };
  new ResizeObserver(cromo).observe(host);
  new ResizeObserver(cromo).observe(win.screen);
  cromo();
  new ResizeObserver(posiziona).observe(win.canvas);
  new ResizeObserver(posiziona).observe(win.screen);
  app.emu.addEventListener('frame', () => { if (!crt.canvas.hidden) crt.draw(); });
  crt.onCambio = applicaCrt;
  applicaCrt();

  win.reloadIni().then(() => {
    app.emu.start(storage.vmPath(P.VM));
    win.canvas.focus();
  });
}

main().catch((e) => {
  console.error(e);
  schermataMessaggio(t('ERRORE IMPREVISTO'), String(e?.stack || e), { errore: true });
});
