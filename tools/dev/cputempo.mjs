// Retro486 - tempo di CPU del thread di emulazione, letto da /proc (solo Linux).
// La velocità (tempo emulato / tempo reale) cala quando la macchina è carica: il thread aspetta il suo turno.
// Il tempo di CPU che il thread usa per un secondo emulato ne risente molto meno, e resta leggibile anche
// quando la velocità è ferma al 100% (il thread allora riposa fra un pezzo e l'altro).
//   const a = istantanea(chrome.pid); ... const b = istantanea(chrome.pid); const c = piuOccupato(a, b);
//   c.ms = ms di CPU del thread più occupato del browser (la CPU emulata), c.pct = % di un core
import fs from 'node:fs';

const HZ = 100; // getconf CLK_TCK

function stat(file) {
  const st = fs.readFileSync(file, 'utf8');
  return st.slice(st.lastIndexOf(')') + 2).split(' '); // [0] stato, [1] ppid, ... [11] utime, [12] stime
}

// root e tutti i suoi discendenti
function discendenti(root) {
  const padre = new Map();
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try { padre.set(Number(d), Number(stat(`/proc/${d}/stat`)[1])); } catch { /* processo finito */ }
  }
  const out = [root];
  for (let i = 0; i < out.length; i++) for (const [p, q] of padre) if (q === out[i]) out.push(p);
  return out;
}

// tempo di CPU (tick) di ogni thread dell'albero di processi
export function istantanea(root) {
  const m = new Map();
  for (const pid of discendenti(root)) {
    let tasks = [];
    try { tasks = fs.readdirSync(`/proc/${pid}/task`); } catch { continue; }
    for (const t of tasks) {
      try { const r = stat(`/proc/${pid}/task/${t}/stat`); m.set(`${pid}/${t}`, Number(r[11]) + Number(r[12])); } catch { /* thread finito */ }
    }
  }
  return { t: Date.now(), m };
}

// il thread che ha usato più CPU fra due istantanee (ms, pct) e tutti i thread insieme (tot_ms, tot_pct).
// Quando la CPU emulata ha margine, il thread più occupato può essere un altro (il sintetizzatore OPL4-ML):
// allora conta il totale, perché gli altri thread fanno lo stesso lavoro con tutte le build.
export function piuOccupato(a, b) {
  let tick = 0, tot = 0;
  for (const [k, v] of b.m) { const d = v - (a.m.has(k) ? a.m.get(k) : v); tot += d; if (d > tick) tick = d; }
  const ms = (tick * 1000) / HZ, wall = b.t - a.t, tot_ms = (tot * 1000) / HZ;
  return { ms, wall, pct: (100 * ms) / wall, tot_ms, tot_pct: (100 * tot_ms) / wall };
}

// ms di CPU per secondo emulato, data la velocità media nella finestra (tot: di tutti i thread)
export function costo(c, velocita, tot = false) {
  const emulati = (c.wall / 1000) * (velocita / 100);
  return emulati > 0 ? Math.round((tot ? c.tot_ms : c.ms) / emulati) : 0;
}
