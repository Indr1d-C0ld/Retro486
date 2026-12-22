// Retro486 - sezione MANUALI: guide, manuali, mappe e soluzioni dei giochi della libreria.
//
// Tre provenienze:
//   manuali/<gioco>.<lingua>.md.txt  le guide rapide scritte per Retro486, pubblicate con il portale. Finiscono
//                                    in .txt perché Apache su Balthasar nega i .md a tutti i siti (403)
//   dati/manuali/                    documenti che si possono distribuire (elenco in stato.php)
//   dati/manuali/riservati/          documenti protetti da copyright: Apache li dà solo all'admin, e con
//                                    loro l'elenco, che si legge solo quando serve
//
// Il lettore è lo stesso nella sezione del portale e nel dialogo che si apre a macchina accesa.

import { h, dialog, formatSize, messageBox, confirm, pickFiles } from '../ui.js';
import * as S from './server.js';
import { t, lingua, campo } from './lingua.js';

// Giochi con una guida nostra: app/manuali/<id>.it.md e <id>.en.md
const GUIDE = new Set(['larry3', 'fta2', 'desert', 'kots', 'stunts', 'simlife', 'wolf3d', 'dreamweb', 'srod1', 'srod2']);
const RISERVATI = 'dati/manuali/riservati/';

let riservati = null; // elenco dei documenti riservati, letto una volta
async function leggiRiservati() {
  if (riservati) return riservati;
  const leggi = async (f) => {
    const r = await fetch(`${RISERVATI}${f}`, { cache: 'no-store' });
    if (r.status === 404) return []; // nessun documento di quel tipo
    if (!r.ok) throw new Error(r.status === 401 ? t('per i documenti riservati serve l\'accesso da amministratore') : `HTTP ${r.status}`);
    return r.json();
  };
  const [serie, utente] = await Promise.all([leggi('indice.json'), leggi('indice-utente.json')]);
  return (riservati = [...serie, ...utente].map((d) => ({ ...d, riservato: true })));
}

// I documenti di un gioco: la guida, quelli aperti, quelli riservati (solo admin).
function documenti(app, gioco, ris) {
  const guida = GUIDE.has(gioco) ? [{ gioco, guida: true, titolo: t('Guida rapida'), url: `manuali/${gioco}.${lingua}.md.txt`, tipo: 'md' }] : [];
  const altri = [...(app.srv.manuali || []), ...ris].filter((d) => d.gioco === gioco)
    .map((d) => ({ ...d, titolo: campo(d, 'titolo'), url: `${d.riservato ? RISERVATI : 'dati/manuali/'}${encodeURIComponent(d.file)}`, tipo: /\.md\.txt$/i.test(d.file) ? 'md' : d.file.split('.').pop().toLowerCase() }));
  return [...guida, ...altri];
}

export const haDocumenti = (app, gioco) => app.admin || GUIDE.has(gioco) || (app.srv.manuali || []).some((d) => d.gioco === gioco);

// ---------------------------------------------------------------- markdown
// Il poco che serve: titoli, elenchi, tabelle, immagini, blocchi ```; **grassetto**, `codice`, [link](https://...).
// Costruisce nodi, mai HTML da stringhe: un documento non può portare codice nella pagina.

function inRiga(testo) {
  const out = [];
  let i = 0;
  for (const m of testo.matchAll(/\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g)) {
    out.push(testo.slice(i, m.index));
    if (m[1]) out.push(h('b', null, m[1]));
    else if (m[2]) out.push(h('kbd', null, m[2]));
    else out.push(h('a', { href: m[4], target: '_blank', rel: 'noopener' }, m[3]));
    i = m.index + m[0].length;
  }
  out.push(testo.slice(i));
  return out;
}

export function markdown(testo, base = '') {
  const out = h('div.r-md');
  const righe = testo.replace(/\r/g, '').split('\n');
  const celle = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => inRiga(c.trim()));
  let par = [];
  const chiudi = () => { if (par.length) out.append(h('p', null, ...par.flatMap((r, i) => (i ? [h('br'), ...inRiga(r)] : inRiga(r))))); par = []; };
  for (let i = 0; i < righe.length; i++) {
    const r = righe[i];
    let m;
    if (!r.trim()) chiudi();
    else if ((m = /^(#{1,3}) (.*)/.exec(r))) { chiudi(); out.append(h(`h${m[1].length + 1}`, null, m[2])); }
    else if ((m = /^!\[([^\]]*)\]\(([\w.-]+)\)$/.exec(r))) { chiudi(); out.append(h('img', { src: base + m[2], alt: m[1], loading: 'lazy' })); }
    else if (r.startsWith('- ')) {
      chiudi();
      const ul = h('ul');
      for (; i < righe.length && righe[i].startsWith('- '); i++) ul.append(h('li', null, ...inRiga(righe[i].slice(2))));
      i--; out.append(ul);
    } else if (r.startsWith('|')) {
      chiudi();
      const tab = [];
      for (; i < righe.length && righe[i].startsWith('|'); i++) tab.push(righe[i]);
      i--;
      out.append(h('div.r-md-tab', null, h('table', null,
        h('thead', null, h('tr', null, ...celle(tab[0]).map((c) => h('th', { scope: 'col' }, ...c)))),
        h('tbody', null, ...tab.slice(2).map((x) => h('tr', null, ...celle(x).map((c) => h('td', null, ...c))))))));
    } else if (r.startsWith('```')) {
      chiudi();
      const cod = [];
      for (i++; i < righe.length && !righe[i].startsWith('```'); i++) cod.push(righe[i]);
      out.append(h('pre', null, cod.join('\n')));
    } else par.push(r);
  }
  chiudi();
  return out;
}

// ---------------------------------------------------------------- lettore

const link = (testo, href, attr = {}) => h('a.r-btn', { href, ...attr }, testo);
const LINGUE = { it: t('in italiano'), en: t('in inglese') };

async function mostraDocumento(d, corpo) {
  const base = d.url.slice(0, d.url.lastIndexOf('/') + 1);
  if (d.tipo === 'pdf') {
    corpo.replaceChildren(
      h('p', null, t('Un PDF{0}. Si apre in un\'altra scheda del browser: qui la macchina resta accesa.', d.byte ? ` (${formatSize(d.byte)})` : '')),
      h('div.r-actions', null, link(t('Apri il PDF'), d.url, { target: '_blank', rel: 'noopener', class: 'r-btn r-big' }), link(t('Scarica'), d.url, { download: d.file })));
    return;
  }
  if (/^(png|jpg|webp|gif)$/.test(d.tipo)) {
    const img = h('img', { src: d.url, alt: d.titolo, onerror: () => corpo.replaceChildren(h('p.r-warn', null, t('Immagine non disponibile.'))) });
    const foglio = h('div.r-mappa', { tabindex: '0', role: 'group', 'aria-label': d.titolo }, img);
    // un clic (o Invio) passa dalla larghezza del riquadro alla misura vera, centrata sul punto scelto
    const ingrandisci = (e) => {
      const r = img.getBoundingClientRect();
      const fx = e.clientX ? (e.clientX - r.left) / r.width : 0.5, fy = e.clientY ? (e.clientY - r.top) / r.height : 0.5;
      if (foglio.classList.toggle('grande')) foglio.scrollTo(img.width * fx - foglio.clientWidth / 2, img.height * fy - foglio.clientHeight / 2);
    };
    foglio.addEventListener('click', ingrandisci);
    foglio.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); ingrandisci(e); } });
    corpo.replaceChildren(h('p.r-note', null, t('Clic o tocco per ingrandire e rimpicciolire.')), foglio);
    return;
  }
  corpo.replaceChildren(h('p', null, t('Attendere...')));
  try {
    const r = await fetch(d.url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const testo = await r.text();
    if (corpo.doc !== d) return; // nel frattempo se n'è scelto un altro
    corpo.replaceChildren(d.tipo === 'md' ? markdown(testo, base) : h('pre.r-doc-testo', null, testo));
  } catch (e) {
    if (corpo.doc === d) corpo.replaceChildren(h('p.r-warn', null, t('Documento non disponibile: {0}', e.message)));
  }
}

// Elenco e lettore affiancati. `solo`: l'id di un gioco (dialogo), altrimenti tutti quelli della libreria.
async function lettore(app, { solo = null, scelto = null, ricarica = null } = {}) {
  let ris = [], avviso = null;
  if (app.admin) {
    try { ris = await leggiRiservati(); } catch (e) { avviso = h('p.r-warn', null, t('Documenti riservati non disponibili: {0}', e.message)); }
  }
  const giochi = (app.srv.libreria || []).filter((x) => (solo ? x.id === solo : true)).map((x) => ({ x, doc: documenti(app, x.id, ris) })).filter((g) => g.doc.length || (app.admin && !solo));
  const titolo = h('div.r-box-title');
  const corpo = h('div.r-doc');
  const azioni = h('div.r-actions');
  const foglio = h('section.r-box.r-lettore', { 'aria-live': 'polite' }, titolo, corpo, azioni);
  const elenco = h('nav.r-indice', { 'aria-label': t('MANUALI') });
  const apri = (g, d, b, utente = true) => {
    elenco.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); if (x === b) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
    titolo.textContent = `${g.x.titolo} · ${d.titolo}`;
    corpo.doc = d;
    if (!solo) app.stato.manuale = `${g.x.id}/${d.file || 'guida'}`;
    azioni.replaceChildren(...[d.riservato ? h('span.r-note', null, t('Riservato: lo vedi solo come amministratore.')) : null,
      app.admin && d.utente ? h('button.r-btn.r-danger', { type: 'button', onclick: () => elimina(d) }, t('Elimina')) : null].filter(Boolean));
    mostraDocumento(d, corpo);
    corpo.scrollTop = 0;
    // su uno schermo stretto il lettore sta sotto l'elenco
    if (utente && elenco.getBoundingClientRect().bottom <= foglio.getBoundingClientRect().top) foglio.scrollIntoView({ block: 'start' });
  };
  const elimina = async (d) => {
    if (!(await confirm(t('Eliminare "{0}" dal server?', d.titolo), { title: t('MANUALI'), yes: t('Elimina'), no: t('Annulla') }))) return;
    try { await S.eliminaManuale(d); } catch (e) { await messageBox({ title: t('MANUALI'), kind: 'error', text: e.message }); return; }
    dimentica(app, d); ricarica?.();
  };
  let primo = null;
  for (const g of giochi) {
    if (!solo) elenco.append(h('h3', null, g.x.titolo));
    for (const d of g.doc) {
      const b = h('button.r-item', { type: 'button' }, d.titolo, h('small', null, [' ', d.tipo === 'pdf' ? 'PDF' : null, d.lingua && d.lingua !== lingua ? h('abbr', { title: LINGUE[d.lingua] }, d.lingua.toUpperCase()) : null,
        d.riservato ? t('riservato') : null].filter(Boolean).flatMap((x, i) => (i > 1 ? [' · ', x] : [x]))));
      b.addEventListener('click', () => apri(g, d, b));
      elenco.append(b);
      const chiave = `${g.x.id}/${d.file || 'guida'}`;
      if (!primo || chiave === scelto || (scelto === g.x.id && primo.g !== g)) primo = { g, d, b };
    }
    if (!solo && app.admin) elenco.append(h('button.r-mini', { type: 'button', 'aria-label': t('Aggiungi un documento a {0}', g.x.titolo), onclick: () => aggiungi(app, g.x, ricarica) }, t('+ Aggiungi')));
  }
  if (!primo) { titolo.textContent = t('MANUALI'); corpo.append(h('p', null, t('Nessun documento.'))); } else { apri(primo.g, primo.d, primo.b, false); if (scelto) setTimeout(() => primo.b.scrollIntoView({ block: 'nearest' }), 0); }
  return h('div', null, avviso, h(`div.r-grid.r-manuali${solo && elenco.childElementCount < 2 ? '.uno' : ''}`, null, h('section.r-box', null, h('div.r-box-title', null, solo ? t('DOCUMENTI') : t('MANUALI')), elenco), foglio));
}

function dimentica(app, d) {
  if (d.riservato) riservati = (riservati || []).filter((x) => x.file !== d.file);
  else app.srv.manuali = (app.srv.manuali || []).filter((x) => x.file !== d.file);
}

async function aggiungi(app, gioco, ricarica) {
  const [f] = await pickFiles({ accept: '.pdf,.txt,.png,.jpg,.jpeg,.webp,.gif' });
  if (!f) return;
  const titolo = h('input', { type: 'text', maxLength: 80, value: f.name.replace(/\.\w+$/, '').replace(/[_.]+/g, ' '), style: { width: '100%' } });
  const aperto = h('input', { type: 'checkbox' });
  const errore = h('div', { role: 'alert', style: { color: '#c00000', minHeight: '1.3em' } });
  const fatto = await dialog({
    title: t('Aggiungi un documento a {0}', gioco.titolo), width: 'min(520px, 94vw)',
    body: [h('p', null, `${f.name} (${formatSize(f.size)})`), h('label', null, t('Titolo'), titolo),
      h('label', { style: { display: 'block', marginTop: '10px' } }, aperto, t(' Aperto a tutti (solo se si può distribuire)')), errore],
    buttons: [{ label: t('Annulla'), value: false }, { label: t('Carica'), value: true, default: true, onClick: async () => {
      if (!titolo.value.trim()) { errore.textContent = t('Manca il titolo'); return false; }
      errore.textContent = t('Attendere...');
      try {
        const { voce } = await S.caricaManuale({ gioco: gioco.id, titolo: titolo.value.trim(), riservato: !aperto.checked, file: f });
        if (aperto.checked) (app.srv.manuali ||= []).push(voce); else (riservati ||= []).push({ ...voce, riservato: true });
        app.stato.manuale = `${gioco.id}/${voce.file}`;
        return true;
      } catch (e) { errore.textContent = e.message; return false; }
    } }],
  });
  if (fatto) ricarica?.();
}

export function pannelloManuali(app) {
  return lettore(app, { scelto: app.stato.manuale || null, ricarica: () => app.mostra('manuali') });
}

// A macchina accesa: i documenti del gioco in corso (o di tutti, da MS-DOS), sopra il monitor.
export async function apriManuali(app, gioco = null) {
  const solo = gioco && haDocumenti(app, gioco) ? gioco : null;
  const corpo = await lettore(app, { solo });
  await dialog({ title: t('MANUALI'), className: 'r-dialogo-manuali', body: h('div.r-screen', null, corpo), buttons: [{ label: t('Chiudi'), value: true, default: true }] });
}
