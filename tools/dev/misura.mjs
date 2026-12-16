#!/usr/bin/env node
// Retro486 - misura la velocità di emulazione in un gioco della libreria, per varianti.
//   node tools/dev/misura.mjs [url] [secondi di attesa] [secondi di misura]
//   VARIANTI='[{"nome":"jit","hw":{"jit":true},"crt":false}]'  varianti (hw sovrascrive i campi del profilo)
//   FOTO=cartella   salva uno screenshot all'inizio e alla fine della misura (FOTO_SERIE=4,8,12: anche a quei secondi dall'avvio)
//   FINESTRA=2560,1080   dimensione della finestra del browser
//   STATO='{"soloSchermo":true,"rumori":true}'   preferenze del portale per la prova
//   JITPARAM=soglia,min_istruzioni,max_chiamate   parametri del ricompilatore (build JIT)
//   Stampa anche il tempo di CPU del thread della CPU emulata (cputempo.mjs, solo Linux): "cpu" in % di un core,
//   "costo" in ms per secondo emulato, che risente del carico della macchina molto meno della velocità.
//   ALTERNA=secondi   finestre alternate fra modi del ricompilatore nella stessa partita (MISURA = numero di
//   finestre; MODI=00,10,11 collegamento dei blocchi e cache di traduzione in ring 3, vedi sotto)
//   PORTA=9340   prima porta di debug di Chromium (una per variante: per prove in parallelo)
//   PROFILO=1   con la build -DWJIT_PROFILE: azzera il profilo del ricompilatore all'inizio della misura e lo stampa alla fine
//   in una variante: "passi" (prova d'uso prima della misura, vedi passi.mjs); COMANDI=file per una prova guidata
//   in una variante: "profilo" (predefinito dx33), "gioco" (parte del titolo nella libreria; predefinito il primo "Avvia"),
//   "tasti": [[secondi dall'avvio, [codici di scansione]], ...] premuti in ordine (es. [[50,[28]]] = Invio a 50 s)
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { istantanea, piuOccupato, costo } from './cputempo.mjs';
import { esecutore, eseguiPassi } from './passi.mjs';
const URL0 = process.argv[2] || 'http://127.0.0.1:8486/';
const ATTESA = Number(process.argv[3] || 45), MISURA = Number(process.argv[4] || 30);
const VARIANTI = (process.env.VARIANTI ? JSON.parse(process.env.VARIANTI) : [
  { nome: 'dx33 mt32 crt', hw: {}, crt: true },
  { nome: 'dx33 mt32 senza crt', hw: {}, crt: false },
  { nome: 'dx33 adlib senza crt', hw: { midi: 'none', mpu: false }, crt: false },
  { nome: 'dx33 muto senza crt', hw: { midi: 'none', mpu: false, sound: 'none' }, crt: false },
]);
const FOTO = process.env.FOTO || '';
const JITPARAM = process.env.JITPARAM || '';
const SERIE = (process.env.FOTO_SERIE || '').split(',').map(Number).filter((x) => x > 0).sort((a, b) => a - b);
const LOG = !!process.env.LOG; // LOG=1: mostra la console della pagina
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [n, v] of VARIANTI.entries()) {
  const PORT = Number(process.env.PORTA || 9340) + n;
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'r486-m-'));
  const chrome = spawn('chromium', ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, `--window-size=${process.env.FINESTRA || '1280,800'}`, '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  let ws, id = 0; const pend = new Map();
  try {
    for (let i = 0; i < 50 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); const p = l.find((t) => t.type === 'page' && t.url === 'about:blank'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch {} if (!ws) await sleep(200); }
    if (!ws) throw new Error('browser non raggiungibile'); if (ws.readyState !== 1) await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
      else if (LOG && m.method === 'Runtime.consoleAPICalled') console.error('  [console]', m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400));
      else if (LOG && m.method === 'Runtime.exceptionThrown') console.error('  [eccezione]', (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').slice(0, 600)); });
    const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
    const js = async (e) => (await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
    console.error('connesso'); await cdp('Page.enable'); if (LOG) await cdp('Runtime.enable'); console.error('page.enable');
    await cdp('Page.navigate', { url: URL0 });
    for (let i = 0; i < 120; i++) { if (await js('!!(window.retro486 && retro486.catalog && retro486.mostra)')) break; await sleep(500); }
    const pid = v.profilo || 'dx33';
    await js(`(() => { const p = retro486.profili.find((x) => x.id === ${JSON.stringify(pid)}); Object.assign(p.hw, ${JSON.stringify(v.hw || {})}); retro486.stato.profilo = ${JSON.stringify(pid)}; retro486.crt.enabled = ${!!v.crt}; Object.assign(retro486.stato, ${process.env.STATO || '{}'}); })()`);
    console.error('portale pronto'); await js(`retro486.mostra('libreria')`); await sleep(9000); console.error('libreria');
    if (v.gioco) {
      const ok = await js(`(() => { const a = [...document.querySelectorAll('article')].find((x) => (x.querySelector('h3')?.textContent || '').includes(${JSON.stringify(v.gioco)})); const b = a && [...a.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Avvia'); if (b) b.click(); return !!b; })()`);
      if (!ok) throw new Error(`gioco "${v.gioco}" non trovato nella libreria`);
    } else await js(`[...document.querySelectorAll('button')].find((b) => b.textContent.includes('Avvia'))?.click()`);
    const jp = v.jitparam || JITPARAM; // per variante: "jitparam":"16,6,0"
    if (jp) { await sleep(3000); await js(`(() => { const m = web86box.module; if (m && m._wjit_set_params) m._wjit_set_params(${jp}); })()`); }
    const foto = async (quando) => { if (!FOTO) return; const r = await cdp('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(FOTO, { recursive: true }); fs.writeFileSync(path.join(FOTO, `${v.nome.replace(/[^a-z0-9]+/gi, '-')}-${quando}.png`), Buffer.from(r.result.data, 'base64')); };
    // FOTO_SERIE=4,8,12: screenshot anche a questi secondi dall'avvio (POST del BIOS, MS-DOS...)
    let passati = jp ? 3 : 0;
    // screenshot della serie e tasti, nell'ordine dei loro secondi
    const eventi = [...SERIE.map((t) => [t, null]), ...(v.tasti || [])].filter(([t]) => t > passati && t < ATTESA).sort((a, b) => a[0] - b[0]);
    for (const [t, codici] of eventi) {
      if (t > passati) { await sleep((t - passati) * 1000); passati = t; }
      if (!codici) await foto(`t${String(t).padStart(3, '0')}`);
      else for (const c of codici) { await js(`web86box.key(true, ${c})`); await sleep(120); await js(`web86box.key(false, ${c})`); await sleep(300); }
    }
    await sleep(Math.max(0, ATTESA - passati) * 1000);
    // prova d'uso: "passi" nella variante o COMANDI=file (passi.mjs), prima della misura
    if (v.passi || process.env.COMANDI) {
      const fotoPasso = async (n) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(FOTO || '.', { recursive: true });
        fs.writeFileSync(path.join(FOTO || '.', `${v.nome.replace(/[^a-z0-9]+/gi, '-')}-${n}.png`), Buffer.from(r.result.data, 'base64')); };
      await eseguiPassi(esecutore({ js, foto: fotoPasso, log: (r) => console.error(`  ${v.nome}: ${r}`) }), v.passi);
    }
    await foto('inizio');
    if (process.env.PROFILO) await js('(() => { const m = web86box.module; if (m && m._wjit_profile_reset) m._wjit_profile_reset(); })()');
    if (process.env.ALTERNA) {
      // ALTERNA=secondi: nella stessa partita, MISURA finestre che girano fra più modi del ricompilatore;
      // stampa velocità e costo di ciascuna e le medie per modo. MODI=00,10,11: blocchi con o senza
      // collegamento (prima cifra; i blocchi si ricompilano, 10 s di assestamento) e cache di traduzione tenuta
      // o no all'ingresso in ring 3 (seconda cifra), Module._wjit_set_mode. Senza MODI: collegamento acceso
      // e spento a tempo di esecuzione (Module._wjit_set_link, i blocchi restano), 3 s di assestamento.
      const L = Number(process.env.ALTERNA), modi = (process.env.MODI || 'L1,L0').split(','), acc = {};
      for (let k = 0; k < MISURA; k++) {
        const mo = modi[k % modi.length];
        if (mo[0] === 'L') await js(`(() => { const m = web86box.module; if (m && m._wjit_set_link) m._wjit_set_link(${mo[1]}); })()`);
        else await js(`(() => { const m = web86box.module; if (m && m._wjit_set_mode) m._wjit_set_mode(${mo[0]}, ${mo[1]}); })()`);
        await sleep(mo[0] === 'L' ? 3000 : 10000);
        // con la build -DWJIT_PROFILE anche le istruzioni dell'ospite per secondo reale (milioni, "mips")
        await js('(() => { const m = web86box.module; if (m && m._wjit_profile_reset) m._wjit_profile_reset(); })()');
        const c0 = istantanea(chrome.pid), w = [];
        for (let i = 0; i < L; i++) { await sleep(1000); w.push(await js('web86box.speedPercent')); }
        const c = piuOccupato(c0, istantanea(chrome.pid)), med = w.reduce((x, y) => x + y, 0) / w.length;
        const ins = await js('(() => { const m = web86box.module; if (!m || !m._wjit_profile) return 0; const p = JSON.parse(m.UTF8ToString(m._wjit_profile())); let n = 0; for (const a of Object.values(p.ins)) for (const b of Object.values(a)) n += b; return n; })()');
        const mips = ins / (c.wall * 1000);
        (acc[mo] ||= []).push([med, costo(c, med), mips]);
        console.log(`${v.nome.padEnd(28)} modo ${mo}  ${med.toFixed(0)}%  cpu ${c.pct.toFixed(0)}%  costo ${costo(c, med)} ms/s${mips ? `  ${mips.toFixed(1)} mips` : ''}`);
      }
      for (const mo of modi) { const x = acc[mo]; if (x) console.log(`${v.nome.padEnd(28)} modo ${mo} media ${(x.reduce((p, q) => p + q[0], 0) / x.length).toFixed(1)}%  costo ${(x.reduce((p, q) => p + q[1], 0) / x.length).toFixed(0)} ms/s  ${(x.reduce((p, q) => p + q[2], 0) / x.length).toFixed(1)} mips  (${x.length} finestre)`); }
      continue;
    }
    const s = [];
    const cpu0 = istantanea(chrome.pid);
    for (let i = 0; i < MISURA; i++) { await sleep(1000); s.push(await js('web86box.speedPercent')); }
    const cpu = piuOccupato(cpu0, istantanea(chrome.pid));
    const media = Math.round(s.reduce((a, b) => a + b, 0) / s.length);
    await foto('fine');
    // cpu: % di un core usata dal thread della CPU emulata; costo: ms di quella CPU per secondo emulato
    console.log(`${v.nome.padEnd(28)} media ${String(media).padStart(3)}%  min ${Math.min(...s)}%  max ${Math.max(...s)}%  cpu ${cpu.pct.toFixed(0)}%  costo ${costo(cpu, media)} ms/s  tutti ${cpu.tot_pct.toFixed(0)}% ${costo(cpu, media, true)} ms/s   ${await js('document.title.split(" - ").slice(3,5).join(" ")')}`);
    // Statistiche del ricompilatore (solo nelle build con il backend WebAssembly).
    const jit = await js('(() => { const m = web86box.module; return m && m._wjit_stats ? m.UTF8ToString(m._wjit_stats()) : ""; })()');
    if (jit) console.log(`${''.padEnd(28)} jit ${jit}`);
    if (process.env.PROFILO) { const pr = await js('(() => { const m = web86box.module; return m && m._wjit_profile ? m.UTF8ToString(m._wjit_profile()) : ""; })()'); console.log(`${''.padEnd(28)} profilo ${pr || '(build senza -DWJIT_PROFILE)'}`); }
  } finally { ws?.close(); chrome.kill('SIGKILL'); fs.rmSync(prof, { recursive: true, force: true }); }
}
