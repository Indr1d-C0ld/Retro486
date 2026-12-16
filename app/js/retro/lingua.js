// Retro486 - lingua del portale (italiano o inglese) e tastiera del PC emulato.
//
// I testi restano scritti in italiano nel codice: t('Accendi') restituisce l'italiano o la traduzione
// di lingua-en.js. I segnaposto {0}, {1}... prendono i valori passati dopo il testo:
//   t('{0} file copiati in C:{1}.', n, cwd)
// Un testo senza traduzione resta in italiano (e nel server di sviluppo lo si segnala in console).
//
// La tastiera del PC emulato (KEYB IT di MS-DOS, kbdit.dll di Windows 3.11) segue la lingua finché non
// la si sceglie a parte: con l'inglese il DOS usa la tastiera americana, come i tasti di chi lo usa.

import { EN } from './lingua-en.js';

const CHIAVE = 'retro486.lingua';
const CHIAVE_TASTIERA = 'retro486.tastiera';
const leggi = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const sviluppo = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

// di serie: italiano nel server di sviluppo (le prove automatiche cercano i testi italiani) e per chi ha
// il browser in italiano, inglese per tutti gli altri
function linguaIniziale() {
  const salvata = leggi(CHIAVE);
  if (salvata === 'it' || salvata === 'en') return salvata;
  if (sviluppo) return 'it';
  return (navigator.languages || [navigator.language || '']).some((l) => /^it\b/i.test(l)) ? 'it' : 'en';
}

export const lingua = linguaIniziale();
document.documentElement.lang = lingua;

const mancanti = new Set();
export function t(testo, ...valori) {
  let s = testo;
  if (lingua === 'en') {
    const tr = EN[testo];
    if (tr !== undefined) s = tr;
    else if (sviluppo && !mancanti.has(testo)) { mancanti.add(testo); console.debug('[Retro486] da tradurre:', JSON.stringify(testo)); }
  }
  return valori.length ? s.replace(/\{(\d+)\}/g, (m, i) => (valori[i] !== undefined ? String(valori[i]) : m)) : s;
}
// per le prove: i testi incontrati senza traduzione
export const daTradurre = () => [...mancanti];

export function impostaLingua(l) {
  try { localStorage.setItem(CHIAVE, JSON.stringify(l)); } catch (e) { /* privato */ }
  location.reload();
}

// 'it' o 'us'
export function tastiera() {
  const t2 = leggi(CHIAVE_TASTIERA);
  if (t2 === 'it' || t2 === 'us') return t2;
  return lingua === 'it' ? 'it' : 'us';
}
export function impostaTastiera(k) {
  try { localStorage.setItem(CHIAVE_TASTIERA, JSON.stringify(k)); } catch (e) { /* privato */ }
}

// Testi di un dato con la sua versione inglese facoltativa: { note: '...', en: { note: '...' } }
export function campo(oggetto, nome) {
  if (lingua === 'en' && oggetto?.en?.[nome]) return oggetto.en[nome];
  return oggetto?.[nome];
}

// Data e ora nel formato della lingua
export const locale = lingua === 'en' ? 'en-GB' : 'it-IT';
