#!/usr/bin/env node
// Retro486 - un pacchetto per ogni gioco della libreria: data/pacchetti/<id>.zip, con i file del
// gioco come stanno sull'hard disk di serie (data/dischi/c.img), percorsi dalla radice di C:
// (GIOCHI/FTA2/...). Il portale lo usa per installare un gioco su un disco scaricato prima che il
// gioco arrivasse, senza toccare il resto del disco (vedi installaGioco in app/js/retro/portale.js).
//
//   node tools/pacchetti-giochi.mjs [--disco data/dischi/c.img]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openImage } from '../app/js/fat.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const i = args.indexOf('--disco');
const DISCO = path.resolve(ROOT, i >= 0 ? args[i + 1] : 'data/dischi/c.img');
const PAC = path.join(ROOT, 'data/pacchetti');
const vol = openImage(new Uint8Array(fs.readFileSync(DISCO)));
const { voci } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/libreria.json'), 'utf8'));
fs.mkdirSync(PAC, { recursive: true });

for (const x of voci) {
  const dir = x.cartella.replace(/^C:/i, '');
  if (!vol.exists(dir)) { console.log(`${x.id}: ${x.cartella} non è sul disco, nessun pacchetto`); continue; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r486-pac-'));
  let n = 0, byte = 0;
  const visita = (dos, rel) => {
    fs.mkdirSync(path.join(tmp, rel), { recursive: true });
    for (const e of vol.list(dos)) {
      const p = `${dos}\\${e.name}`, r = path.join(rel, e.name);
      if (e.isDir) { visita(p, r); continue; }
      const dati = vol.readFile(p);
      fs.writeFileSync(path.join(tmp, r), dati);
      if (e.mtime) fs.utimesSync(path.join(tmp, r), e.mtime, e.mtime);
      n++; byte += dati.length;
    }
  };
  visita(dir, dir.split('\\').filter(Boolean).join('/'));
  const out = path.join(PAC, `${x.id}.zip`);
  fs.rmSync(out, { force: true });
  execFileSync('7z', ['a', '-tzip', '-mx=7', '-bd', out, dir.split('\\').filter(Boolean)[0]], { cwd: tmp, stdio: 'ignore' });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`${x.id}: ${n} file, ${(byte / 1048576).toFixed(1)} MB -> ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB)`);
}
