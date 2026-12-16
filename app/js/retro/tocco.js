// Retro486 - tablet e telefoni: lo schermo emulato come un trackpad e una tastiera a schermo.
//
// Schermo:  un dito che scorre muove il mouse del PC emulato (relativo, come un trackpad);
//           un tocco breve è il clic sinistro, due dita il clic destro; tenere premuto mezzo
//           secondo tiene giù il sinistro per trascinare. Con un mouse "tablet" (assoluto)
//           il puntatore va dove si tocca.
// Tastiera: tasti che sul tablet mancano (Esc, F1-F10, frecce, Invio, Tab, Ctrl, Alt, Maiusc
//           e altri) più "ABC", che apre la tastiera del sistema: le lettere digitate arrivano al
//           PC emulato come tasti della tastiera scelta in CONFIGURA (italiana, KEYB IT, o americana).

import { h } from '../ui.js';
import { CODE_TO_XT } from '../input.js';
import { t, tastiera } from './lingua.js';

export const touchPrincipale = () => matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);

const SINISTRO = 1, DESTRO = 2; // bit di mouse_set_buttons_ex: 1 sinistro, 2 destro, 4 centrale

export function attivaTrackpad(win, emu) {
  const t = win.canvas;
  t.style.touchAction = 'none';
  let tocco = null;  // { x, y, t0, mosso, dita, giu }
  let timer = 0;
  const ass = () => win.input?.absolute;
  const assoluto = (p) => {
    const r = t.getBoundingClientRect();
    emu.mouseAbs(Math.min(1, Math.max(0, (p.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (p.clientY - r.top) / r.height)), true);
  };
  const clic = (bit) => { emu.mouseButtons(bit); setTimeout(() => emu.mouseButtons(0), 60); };

  t.addEventListener('touchstart', (e) => {
    e.preventDefault(); // niente eventi del mouse simulati (catturerebbero il puntatore) e niente scorrimento
    t.focus();
    const p = e.touches[0];
    if (!tocco) tocco = { x: p.clientX, y: p.clientY, t0: performance.now(), mosso: 0, dita: e.touches.length, giu: false };
    tocco.dita = Math.max(tocco.dita, e.touches.length);
    if (ass()) assoluto(p);
    clearTimeout(timer);
    if (e.touches.length === 1) timer = setTimeout(() => { if (tocco && tocco.mosso < 8) { tocco.giu = true; emu.mouseButtons(SINISTRO); navigator.vibrate?.(15); } }, 500);
  }, { passive: false });

  t.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!tocco || e.touches.length !== 1) return;
    const p = e.touches[0];
    const dx = p.clientX - tocco.x, dy = p.clientY - tocco.y;
    tocco.x = p.clientX; tocco.y = p.clientY;
    tocco.mosso += Math.abs(dx) + Math.abs(dy);
    if (tocco.mosso >= 8 && !tocco.giu) clearTimeout(timer);
    if (ass()) assoluto(p);
    else emu.mouseMove(Math.round(dx * 1.6), Math.round(dy * 1.6));
  }, { passive: false });

  const fine = (e) => {
    e.preventDefault();
    if (!tocco || e.touches.length) return;
    clearTimeout(timer);
    const breve = performance.now() - tocco.t0 < 300 && tocco.mosso < 10;
    if (tocco.giu) emu.mouseButtons(0);
    else if (breve) clic(tocco.dita >= 2 ? DESTRO : SINISTRO);
    tocco = null;
  };
  t.addEventListener('touchend', fine, { passive: false });
  t.addEventListener('touchcancel', fine, { passive: false });
}

// Carattere digitato -> [maiuscolo?, codice del tasto] sulla tastiera italiana (KEYB IT di MS-DOS).
const SIMBOLI = {
  ' ': [0, 'Space'], '.': [0, 'Period'], ',': [0, 'Comma'], '-': [0, 'Slash'], '_': [1, 'Slash'], ':': [1, 'Period'], ';': [1, 'Comma'],
  '\\': [0, 'Backquote'], '|': [1, 'Backquote'], '\'': [0, 'Minus'], '?': [1, 'Minus'], '+': [0, 'BracketRight'], '*': [1, 'BracketRight'],
  '!': [1, 'Digit1'], '"': [1, 'Digit2'], '£': [1, 'Digit3'], '$': [1, 'Digit4'], '%': [1, 'Digit5'], '&': [1, 'Digit6'], '/': [1, 'Digit7'],
  '(': [1, 'Digit8'], ')': [1, 'Digit9'], '=': [1, 'Digit0'], '<': [0, 'IntlBackslash'], '>': [1, 'IntlBackslash'],
  'è': [0, 'BracketLeft'], 'é': [1, 'BracketLeft'], 'ò': [0, 'Semicolon'], 'ç': [1, 'Semicolon'], 'à': [0, 'Quote'], '°': [1, 'Quote'],
  'ù': [0, 'Backslash'], '§': [1, 'Backslash'], 'ì': [0, 'Equal'], '^': [1, 'Equal'],
};
// La stessa cosa sulla tastiera americana (quando in CONFIGURA il PC ha la tastiera US).
const SIMBOLI_US = {
  ' ': [0, 'Space'], '.': [0, 'Period'], ',': [0, 'Comma'], '/': [0, 'Slash'], '?': [1, 'Slash'], ';': [0, 'Semicolon'], ':': [1, 'Semicolon'],
  '\'': [0, 'Quote'], '"': [1, 'Quote'], '[': [0, 'BracketLeft'], '{': [1, 'BracketLeft'], ']': [0, 'BracketRight'], '}': [1, 'BracketRight'],
  '\\': [0, 'Backslash'], '|': [1, 'Backslash'], '-': [0, 'Minus'], '_': [1, 'Minus'], '=': [0, 'Equal'], '+': [1, 'Equal'], '`': [0, 'Backquote'], '~': [1, 'Backquote'],
  '!': [1, 'Digit1'], '@': [1, 'Digit2'], '#': [1, 'Digit3'], '$': [1, 'Digit4'], '%': [1, 'Digit5'], '^': [1, 'Digit6'], '&': [1, 'Digit7'], '*': [1, 'Digit8'],
  '(': [1, 'Digit9'], ')': [1, 'Digit0'], '<': [1, 'Comma'], '>': [1, 'Period'],
};
function tastoPerCarattere(c) {
  if (/^[a-z]$/.test(c)) return [0, `Key${c.toUpperCase()}`];
  if (/^[A-Z]$/.test(c)) return [1, `Key${c}`];
  if (/^[0-9]$/.test(c)) return [0, `Digit${c}`];
  if (tastiera() === 'us') {
    if (SIMBOLI_US[c]) return SIMBOLI_US[c];
    const nuda = c.normalize('NFD').replace(/\p{M}+/gu, ''); // è -> e: la tastiera americana non ha accentate
    return nuda !== c && nuda.length === 1 ? tastoPerCarattere(nuda) : null;
  }
  return SIMBOLI[c] || null;
}

const premi = (emu, codice, giu) => { const x = CODE_TO_XT[codice]; if (x !== undefined) emu.key(giu, x); };

export function creaTastiera(emu, { riporta } = {}) {
  const mod = new Set(); // Ctrl, Alt, Maiusc "agganciati" fino al prossimo tasto
  const testoMod = { ControlLeft: t('Ctrl'), AltLeft: t('Alt'), ShiftLeft: t('Maiusc') };
  // I tasti partono uno alla volta (premuto, 40 ms, rilasciato): una parola digitata di colpo non
  // sovrappone i tasti, e un Maiusc per una lettera non tocca quella dopo.
  let coda = Promise.resolve();
  const aspetta = (ms) => new Promise((r) => setTimeout(r, ms));
  const invia = (codice, extra = []) => {
    const usati = [...new Set([...mod, ...extra])];
    mod.clear();
    el.querySelectorAll('.r-tasto.mod').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
    coda = coda.then(async () => {
      for (const m of usati) premi(emu, m, true);
      premi(emu, codice, true);
      await aspetta(40);
      premi(emu, codice, false);
      for (const m of usati) premi(emu, m, false);
      await aspetta(20);
    });
  };
  const tasto = (etichetta, codice, largo = 1) => h('button.r-tasto', { type: 'button', style: { flexGrow: String(largo) }, 'aria-label': etichetta,
    onpointerdown: (e) => { e.preventDefault(); invia(codice); riporta?.(); } }, etichetta);
  const modificatore = (codice) => {
    const b = h('button.r-tasto.mod', { type: 'button', 'aria-pressed': 'false', style: { flexGrow: '1.5' }, onpointerdown: (e) => {
      e.preventDefault();
      if (mod.has(codice)) mod.delete(codice); else mod.add(codice);
      b.classList.toggle('on', mod.has(codice)); b.setAttribute('aria-pressed', String(mod.has(codice)));
    } }, testoMod[codice]);
    return b;
  };

  // tastiera del sistema per lettere, cifre e simboli
  const campo = h('input.r-tastiera-campo', { type: 'text', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: false, 'aria-label': t('Testo da digitare nel PC emulato') });
  campo.addEventListener('beforeinput', (e) => {
    e.preventDefault();
    if (e.inputType === 'deleteContentBackward') return invia('Backspace');
    if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') return invia('Enter');
    for (const c of e.data || '') {
      const t = tastoPerCarattere(c);
      if (!t) continue;
      const [maiusc, codice] = t;
      invia(codice, maiusc ? ['ShiftLeft'] : []);
    }
  });
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); invia('Enter'); } });

  const riga = (...tasti) => h('div.r-tastiera-riga', null, ...tasti);
  const el = h('div.r-tastiera', { hidden: true, role: 'group', 'aria-label': t('Tastiera a schermo') },
    riga(tasto('Esc', 'Escape'), ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => tasto(`F${n}`, `F${n}`)), tasto(t('Canc'), 'Delete'), tasto('⌫', 'Backspace', 1.5)),
    riga(tasto('Tab', 'Tab', 1.5), modificatore('ControlLeft'), modificatore('AltLeft'), modificatore('ShiftLeft'), tasto('S', 'KeyS'), tasto('N', 'KeyN'), tasto('Y', 'KeyY'),
      tasto(t('Spazio'), 'Space', 3), tasto(t('Invio'), 'Enter', 2),
      h('button.r-tasto', { type: 'button', onclick: () => { campo.focus(); } }, 'ABC'),
      tasto('◀', 'ArrowLeft'), tasto('▲', 'ArrowUp'), tasto('▼', 'ArrowDown'), tasto('▶', 'ArrowRight')),
    campo);
  return { el, mostra(v) { el.hidden = !v; if (!v) campo.blur(); }, get visibile() { return !el.hidden; } };
}
