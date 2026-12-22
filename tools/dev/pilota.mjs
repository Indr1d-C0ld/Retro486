#!/usr/bin/env node
// Retro486 - avvia un gioco della libreria in Chromium headless e lo tiene acceso in attesa di comandi:
// serve a provare un gioco a mano e a fotografarlo (anche per le copertine).
//   node tools/dev/pilota.mjs <id voce> [porta 9500] [url]      profilo: PROFILO=dx2-66  hardware: HW='{"jit":false}'   FOTO=cartella
//   con «dos» al posto dell'id si accende al prompt di MS-DOS; CD=dreamweb.iso mette un disco nel lettore
//   curl 'http://127.0.0.1:9500/foto?n=titolo'          lo schermo del PC, a pixel pieni
//   curl 'http://127.0.0.1:9500/tasti?t=Enter,ArrowDown,KeyA,Shift+Digit1'
//   curl 'http://127.0.0.1:9500/mouse?x=10&y=-5&b=1'    movimento relativo, poi clic
//   curl 'http://127.0.0.1:9500/js?e=web86box.speedPercent'    curl 'http://127.0.0.1:9500/fine'
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
const VOCE = process.argv[2], PORTA = Number(process.argv[3] || 9500), URL0 = process.argv[4] || 'http://127.0.0.1:8486/';
const FOTO = process.env.FOTO || '/tmp/retro486-pilota';
fs.mkdirSync(FOTO, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'r486-p-'));
const chrome = spawn('chromium', ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
  `--remote-debugging-port=${PORTA + 100}`, `--user-data-dir=${prof}`, '--window-size=1280,1000', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
let ws, id = 0; const pend = new Map();
for (let i = 0; i < 50 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORTA + 100}/json`)).json(); const p = l.find((t) => t.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch { /* non ancora */ } if (!ws) await sleep(200); }
if (ws.readyState !== 1) await new Promise((r) => ws.addEventListener('open', r, { once: true }));
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') console.error('[eccezione]', (m.params.exceptionDetails.exception?.description || '').slice(0, 400)); });
const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => { const r = await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result?.exceptionDetails ? { errore: r.result.exceptionDetails.exception?.description } : r.result?.result?.value; };
await cdp('Page.enable'); await cdp('Runtime.enable');
await cdp('Page.navigate', { url: URL0 });
for (let i = 0; i < 120; i++) { if (await js('!!(window.retro486 && retro486.catalog && retro486.mostra && retro486.srv)') === true) break; await sleep(500); }
await js(`(() => { retro486.stato.profilo = ${JSON.stringify(process.env.PROFILO || '')} || retro486.srv.libreria.find((v) => v.id === ${JSON.stringify(VOCE)})?.profilo || 'dx33'; retro486.crt.enabled = false; ${process.env.HW ? `Object.assign(retro486.profili.find((p) => p.id === retro486.stato.profilo).hw, ${process.env.HW});` : ''} ${process.env.CD ? `retro486.stato.media.cd = '${process.env.CD}';` : ''} retro486.mostra('${VOCE === 'dos' ? 'sistema' : 'libreria'}'); })()`);
await sleep(3000);
const TITOLO = await js(`retro486.srv.libreria.find((v) => v.id === ${JSON.stringify(VOCE)})?.titolo`);
console.log(TITOLO || VOCE, await js(VOCE === 'dos' ? `(() => { const b = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('ACCENDI')); b?.click(); return !!b; })()` : `(() => { const c = [...document.querySelectorAll('.r-card')].find((c) => c.querySelector('h3')?.textContent === ${JSON.stringify(TITOLO)}); const b = c && [...c.querySelectorAll('button')].find((b) => b.textContent.includes('Avvia')); b?.click(); return !!b; })()`));

const TASTI = { Enter: 13, Escape: 27, Space: 32, Backspace: 8, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, ShiftLeft: 16, ControlLeft: 17, AltLeft: 18 };
const premi = (type, code) => js(`document.body.dispatchEvent(new KeyboardEvent(${JSON.stringify(type)}, { code: ${JSON.stringify(code)}, key: ${JSON.stringify(code.replace(/^(Key|Digit)/, '').toLowerCase())}, keyCode: ${TASTI[code] || 0}, bubbles: true, cancelable: true }))`);
const MOD = { Shift: 'ShiftLeft', Ctrl: 'ControlLeft', Alt: 'AltLeft' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), q = u.searchParams; let out = 'ok';
  try {
    if (u.pathname === '/foto') {
      const f = path.join(FOTO, `${q.get('n') || VOCE}.png`);
      // ?pagina=1: tutta la pagina; altrimenti il quadro del PC, a pixel pieni e senza monitor
      const dati = q.get('pagina') ? (await cdp('Page.captureScreenshot', { format: 'png' })).result.data
        : (await js(`web86box.canvas.toDataURL('image/png')`)).split(',')[1];
      fs.writeFileSync(f, Buffer.from(dati, 'base64')); out = f;
    } else if (u.pathname === '/tasti') {
      for (const t of q.get('t').split(',')) {
        const parti = t.split(/[+ ]/), c = parti.pop(), m = parti.map((x) => MOD[x] || x);
        for (const x of m) { await premi('keydown', x); await sleep(60); }
        await premi('keydown', c); await sleep(Number(q.get('ms') || 90)); await premi('keyup', c);
        for (const x of m) await premi('keyup', x);
        await sleep(Number(q.get('pausa') || 150));
      }
    } else if (u.pathname === '/mouse') {
      let x = Number(q.get('x') || 0), y = Number(q.get('y') || 0);
      await js("web86box.command('mouse_capture 1')");
      const passo = (v) => Math.sign(v) * Math.min(Math.abs(v), 20);
      while (x || y) { const dx = passo(x), dy = passo(y); await js(`web86box.mouseMove(${dx}, ${dy})`); x -= dx; y -= dy; await sleep(25); }
      if (q.get('b')) { await sleep(150); await js(`web86box.mouseButtons(${Number(q.get('b'))})`); await sleep(150); await js('web86box.mouseButtons(0)'); }
    } else if (u.pathname === '/js') out = JSON.stringify(await js(q.get('e')));
    else if (u.pathname === '/fine') { res.end('ciao\n'); ws.close(); chrome.kill('SIGKILL'); await sleep(500); fs.rmSync(prof, { recursive: true, force: true }); process.exit(0); }
  } catch (e) { out = `errore: ${e.message}`; }
  res.end(`${out}\n`);
}).listen(PORTA, '127.0.0.1', () => console.log('pronto', PORTA));
