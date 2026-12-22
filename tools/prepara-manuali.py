#!/usr/bin/env python3
"""Retro486 - prepara data/manuali (sul server: dati/manuali) da tools/manuali.json.

  python3 tools/prepara-manuali.py

  data/manuali/            documenti che si possono distribuire, aperti a tutti, con indice.json
  data/manuali/riservati/  documenti protetti: sul server Apache li dà solo all'admin

I testi diventano UTF-8; il manuale di DreamWeb diventa il markdown che legge il portale
(app/js/retro/manuali.js); il .doc di Faery Tale Adventure II passa da LibreOffice.
Un sorgente che manca si segnala e si salta. I file caricati dal portale (u*) non si toccano.
"""
import json, re, shutil, subprocess, sys, tempfile
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
USCITA = RADICE / 'data' / 'manuali'
# lettere del Mac rimaste nel testo di Windows: virgolette e apostrofi del manuale di FTA2
MAC = str.maketrans({'Õ': '’', 'Ô': '‘', 'Ò': '“', 'Ó': '”', '\xad': ''})


def leggi(p):
    b = p.read_bytes().rstrip(b'\x1a')
    for c in ('utf-8-sig', 'cp437'):
        try:
            return b.decode(c).replace('\r\n', '\n').replace('\r', '\n')
        except UnicodeDecodeError:
            pass


def dreamweb(p):
    """Da testo a 78 colonne a markdown: titoli in maiuscolo, paragrafi ricomposti, le due figure."""
    out, par = ['![Copertina](dreamweb-copertina.png)', ''], []

    def chiudi():
        if par:
            out.append('\n'.join(par)); out.append(''); par.clear()
    figura, prec = False, 0
    for r in leggi(p).split('\n'):
        s = r.rstrip()
        disegno = bool(re.match(r'^(\d-+|      )', s)) and ('|' in s or '--' in s)
        if disegno:
            if not figura:
                chiudi(); out += ['![La schermata principale](dreamweb-schermata.gif)', '']; figura = True
            continue
        if not s:
            chiudi()
        elif s == 'Guida al Dreamweb':
            out += ['# ' + s, '']
        elif not par and s == s.upper() and re.search('[A-Z]{3}', s) and not re.search(r'  |[!:.]$', s):
            out += ['## ' + s, '']
        elif re.search(r'\S {3,}\S', s):
            par.append('`' + re.sub(r' {3,}', ' ', s) + '`')
        elif s in ('DREAMWEB)', 'DREAMWEB'):  # la coda del riquadro con i comandi del DOS
            par.append('`' + s + '`')
        elif par and prec > 55 and not s.startswith('- ') and not par[-1].startswith('`'):
            par[-1] += ' ' + s.strip()
        else:
            par.append(s.strip())
        prec = len(s)
    chiudi()
    d = p.parent
    shutil.copyfile(d / 'coverit.png', USCITA / 'dreamweb-copertina.png')
    shutil.copyfile(d / 'screenit.gif', USCITA / 'dreamweb-schermata.gif')
    return '\n'.join(out)


def doc(p):
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['soffice', f'-env:UserInstallation=file://{t}/profilo', '--headless', '--convert-to', 'txt:Text:UTF8', '--outdir', t, str(p)],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return leggi(Path(t) / (p.stem + '.txt')).translate(MAC)


FORMATI = {'dreamweb': dreamweb, 'doc': doc, 'desert': lambda p: re.sub(r'\^\d', '', leggi(p))}


def main():
    voci = json.loads((RADICE / 'tools/manuali.json').read_text())['documenti']
    giochi = {v['id'] for v in json.loads((RADICE / 'tools/libreria.json').read_text())['voci']}
    indici, mancanti = {False: [], True: []}, 0
    for r in (False, True):
        (USCITA / 'riservati' if r else USCITA).mkdir(parents=True, exist_ok=True)
    for v in voci:
        ris = bool(v.get('riservato'))
        src = Path(v['sorgente']).expanduser()
        src = src if src.is_absolute() else RADICE / src
        if v['gioco'] not in giochi:
            sys.exit(f"{v['file']}: gioco sconosciuto {v['gioco']}")
        if not src.is_file():
            print(f'manca {src}: {v["file"]} saltato', file=sys.stderr); mancanti += 1; continue
        dst = (USCITA / 'riservati' if ris else USCITA) / v['file']
        if v.get('formato'):
            dst.write_text(FORMATI[v['formato']](src))
        elif dst.suffix in ('.txt', '.md'):
            dst.write_text(leggi(src))
        elif not dst.exists() or dst.stat().st_size != src.stat().st_size:
            shutil.copyfile(src, dst)
        indici[ris].append({k: v[k] for k in ('gioco', 'file', 'titolo', 'lingua', 'en') if k in v} | {'byte': dst.stat().st_size})
    for r, d in ((False, USCITA), (True, USCITA / 'riservati')):
        (d / 'indice.json').write_text(json.dumps(indici[r], ensure_ascii=False, indent=1) + '\n')
        print(f'{d.relative_to(RADICE)}: {len(indici[r])} documenti')
    return 1 if mancanti else 0


if __name__ == '__main__':
    sys.exit(main())
