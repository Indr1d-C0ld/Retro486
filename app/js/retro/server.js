// Retro486 - dialogo con il backend su Balthasar (api/*.php) e con lo storage
// del browser (OPFS), dove vive la copia di lavoro della macchina.
//
// Sul server: dati/dischi/<nome>.img.gz (hard disk compressi), dati/libreria.json,
// dati/profili.json (profili personalizzati), dati/nvr/<scheda>.nvr (CMOS),
// dati/media/* (immagini di floppy e CD).

import * as storage from '../storage.js';
import { VM } from './profili.js';
import { t } from './lingua.js';

const API = 'api/';

// Errore del server con il suo messaggio (il campo "errore" delle API) e il codice HTTP: 401/403 =
// accesso da rifare, 409 = un altro dispositivo ha salvato nel frattempo (conflitto: true).
function erroreServer(status, testo) {
  let msg = '';
  try { msg = JSON.parse(testo).errore || ''; } catch (e) { /* non JSON: pagina di Apache */ }
  if (status === 401 || status === 403) msg = t('Accesso da amministratore scaduto o mancante: rifai "Accedi" dalla barra di stato.');
  const e = new Error(msg || t('il server ha risposto HTTP {0}', status));
  e.status = status;
  e.conflitto = status === 409;
  return e;
}

async function json(url, opts) {
  const r = await fetch(url, { cache: 'no-store', ...opts });
  if (!r.ok) throw erroreServer(r.status, await r.text().catch(() => ''));
  return r.json();
}

// mtime dei file del server che il portale riscrive (X-Versione: vedi api/_comune.php)
const versioni = {};

// L'ultima risposta buona di stato.php resta nel browser: senza server la libreria e i supporti già
// scaricati si usano lo stesso (i giochi sono sull'hard disk di questo browser, i CD nel suo storage).
const CACHE_STATO = 'retro486.ultimo-stato';

export async function stato() {
  try {
    const r = await json(`${API}stato.php`);
    Object.assign(versioni, r.versioni || {});
    try { localStorage.setItem(CACHE_STATO, JSON.stringify({ libreria: r.libreria, media: r.media, manuali: r.manuali, profili: r.profili, versione: r.versione })); } catch (e) { /* pieno o privato */ }
    return r;
  } catch (e) {
    console.warn('[Retro486] backend non raggiungibile:', e.message);
    let c = {};
    try { c = JSON.parse(localStorage.getItem(CACHE_STATO) || '{}') || {}; } catch (e2) { /* rovinato */ }
    return { offline: true, dischi: [], libreria: c.libreria || [], profili: c.profili || [], media: c.media || [], manuali: c.manuali || [], nvr: [], versione: c.versione || '' };
  }
}

async function putJson(chiave, url, dati) {
  const res = await json(url, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Retro486': '1', 'X-Versione': String(versioni[chiave] ?? '') }, body: JSON.stringify(dati) });
  if (res.mtime) versioni[chiave] = res.mtime;
  return res;
}

export const salvaProfili = (profili) => putJson('profili', `${API}profili.php`, profili);

// Le voci della libreria aggiunte dal portale (quelle con utente: true).
export const salvaLibreriaUtente = (voci) => putJson('libreria', `${API}libreria.php`, voci);
export async function caricaCopertina(id, file) {
  return json(`${API}libreria.php?copertina=${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'X-Retro486': '1' }, body: file });
}

// Documenti della sezione MANUALI aggiunti dal portale (gli altri li pubblica deploy/pubblica-dati.sh).
export async function caricaManuale({ gioco, titolo, riservato, file }) {
  const q = new URLSearchParams({ gioco, titolo, nome: file.name, riservato: riservato ? '1' : '0' });
  return json(`${API}manuali.php?${q}`, { method: 'PUT', headers: { 'X-Retro486': '1' }, body: file });
}
export async function eliminaManuale({ file, riservato }) {
  return json(`${API}manuali.php?${new URLSearchParams({ file, riservato: riservato ? '1' : '0' })}`, { method: 'DELETE', headers: { 'X-Retro486': '1' } });
}

// ---- hard disk ----------------------------------------------------------------

const LOCALE = 'retro486.disco'; // { nome, server: mtime della copia scaricata, modificato: bool }

export function infoLocale() {
  try { return JSON.parse(localStorage.getItem(LOCALE) || 'null'); } catch (e) { return null; }
}
function setInfoLocale(v) { try { localStorage.setItem(LOCALE, JSON.stringify(v)); } catch (e) { /* privato */ } }
export function segnaModificato() { const i = infoLocale(); if (i) setInfoLocale({ ...i, modificato: true }); }

export const hddRel = (nome = 'c') => `vms/${VM}/${nome}.img`;
export const hddPath = (nome = 'c') => `${storage.vmPath(VM)}${nome}.img`;

export async function discoLocalePresente(nome = 'c') {
  try { return (await storage.getFile(hddRel(nome))).size > 0; } catch (e) { return false; }
}

// Scarica l'hard disk dal server (gzip) e lo decomprime in streaming nello storage del browser.
export async function scaricaDisco(disco, onProgress) {
  const r = await fetch(`dati/dischi/${disco.file}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(t('Download dell\'hard disk: HTTP {0}', r.status));
  const total = Number(r.headers.get('Content-Length')) || disco.byte_gz || 0;
  let done = 0;
  const counted = r.body.pipeThrough(new TransformStream({
    transform(chunk, ctl) { done += chunk.byteLength; onProgress?.(done, total, 'scarico'); ctl.enqueue(chunk); },
  }));
  const raw = disco.file.endsWith('.gz') ? counted.pipeThrough(new DecompressionStream('gzip')) : counted;
  const blob = await new Response(raw).blob();
  onProgress?.(0, blob.size, 'scrivo');
  await storage.writeFile(hddRel(disco.nome), blob, (d, t) => onProgress?.(d, t, 'scrivo'));
  setInfoLocale({ nome: disco.nome, server: disco.mtime, modificato: false });
}

// Carica la copia di lavoro sul server, compressa. Se dopo il download di questa copia un altro
// dispositivo ha salvato il disco, il server risponde 409 (errore con conflitto: true); forza lo ignora.
export async function caricaDisco(nome = 'c', onProgress, { forza = false } = {}) {
  const info = infoLocale();
  const f = await storage.getFile(hddRel(nome));
  onProgress?.(0, f.size, 'comprimo');
  const gz = await new Response(f.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  onProgress?.(0, gz.size, 'invio');
  const res = await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', `${API}disco.php?nome=${encodeURIComponent(nome)}`);
    x.upload.onprogress = (e) => onProgress?.(e.loaded, e.total, 'invio');
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve(JSON.parse(x.responseText)) : reject(erroreServer(x.status, x.responseText)));
    x.onerror = () => reject(new Error(t('Errore di rete durante l\'invio')));
    x.setRequestHeader('Content-Type', 'application/gzip');
    x.setRequestHeader('X-Retro486', '1');
    x.setRequestHeader('X-Dimensione-Originale', String(f.size));
    x.setRequestHeader('X-Versione', forza ? 'forza' : String(info?.nome === nome && info.server ? info.server : ''));
    x.send(gz);
  });
  setInfoLocale({ nome, server: res.mtime, modificato: false });
  return res;
}

// ---- CMOS (NVRAM) --------------------------------------------------------------------

export async function nvrLocale(machine) {
  try { return await storage.fileExists(`vms/${VM}/nvr/${machine}.nvr`); } catch (e) { return false; }
}

// Prima accensione di una scheda madre: usa la CMOS del server, poi quella predefinita del portale.
export async function preparaNvr(machine, srv) {
  if (await nvrLocale(machine)) return 'locale';
  for (const url of [srv?.nvr?.includes(machine) ? `dati/nvr/${machine}.nvr` : null, `profili/nvr/${machine}.nvr`]) {
    if (!url) continue;
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) continue;
    await storage.writeFile(`vms/${VM}/nvr/${machine}.nvr`, await r.arrayBuffer());
    return url;
  }
  return null;
}

export async function salvaNvrSulServer(machine) {
  const f = await storage.getFile(`vms/${VM}/nvr/${machine}.nvr`);
  return json(`${API}nvr.php?macchina=${encodeURIComponent(machine)}`, { method: 'PUT', headers: { 'X-Retro486': '1' }, body: f });
}

// ---- media (floppy, CD) ----------------------------------------------------------------

export async function preparaMedia(m, onProgress) {
  const rel = `vms/${VM}/media/${m.file}`;
  if (await storage.fileExists(rel)) {
    const f = await storage.getFile(rel);
    if (f.size === m.byte) return `${storage.vmPath(VM)}media/${m.file}`;
  }
  // un CD può pesare centinaia di MB: prima lo spazio del browser, poi un download in streaming
  if (!navigator.onLine) throw new Error(t('{0} non è ancora in questo browser e la connessione manca', m.nome));
  const st = await storage.estimate();
  if (st?.quota && m.byte && st.quota - st.usage < m.byte * 1.1)
    throw new Error(t('Spazio del browser insufficiente per {0}: servono {1} MB, liberi {2} MB.', m.nome, Math.ceil(m.byte / 1048576), Math.floor((st.quota - st.usage) / 1048576)));
  const r = await fetch(`dati/media/${encodeURIComponent(m.file)}`);
  if (!r.ok) throw new Error(t('Download di {0}: HTTP {1}', m.nome, r.status));
  await storage.writeStream(rel, r.body, Number(r.headers.get('Content-Length')) || m.byte || 0, onProgress);
  return `${storage.vmPath(VM)}media/${m.file}`;
}
