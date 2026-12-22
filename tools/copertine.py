#!/usr/bin/env python3
"""Retro486 - le copertine della libreria (256x320), ricavate dalle schermate dei giochi stessi.

    python3 tools/copertine.py          media/giochi/schermate/*.png -> media/giochi/<id>.png

Le schermate si prendono con tools/dev/pilota.mjs; quella di Dreamweb è la copertina del manuale
italiano distribuito con il gioco. Ogni copertina è una pila di ritagli (file, x0, y0, x1, y1) larghi
quanto la copertina, su uno sfondo. Le coordinate sono sulla schermata portata a 640x480 (4:3).
"""
import os
from PIL import Image

QUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'media', 'giochi')
L, A = 256, 320
COPERTINE = {
    'larry3':    ('#000000', [('larry3', 0, 0, 384, 480)]),
    'fta2':     ('#000000', [('fta2', 90, 30, 442, 470)]),
    'desert':   ('#000000', [('desert', 118, 0, 502, 480)]),
    'kots':      ('#366318', [('kots', 80, 0, 560, 290), ('kots-2', 190, 55, 504, 257)]),
    'stunts':    ('#000000', [('stunts', 122, 0, 506, 222), ('stunts', 300, 296, 640, 452)]),
    'simlife':  ('#000000', [('simlife', 209, 98, 441, 388)]),
    'wolf3d':    ('#383838', [('wolf3d', 60, 0, 600, 112), ('wolf3d', 0, 118, 398, 480)]),
    'dreamweb': ('#000000', [('dreamweb', 0, 0, 353, 372), ('dreamweb', 0, 430, 353, 500)]),
    'srod1':    ('#000000', [('srod1', 36, 0, 596, 480)]),
    'srod2':     ('#000000', [('srod2', 20, 0, 404, 480)]),
}

for nome, (sfondo, ritagli) in COPERTINE.items():
    pezzi = []
    for file, *zona in ritagli:
        im = Image.open(os.path.join(QUI, 'schermate', f'{file}.png')).convert('RGB')
        if file != 'dreamweb':
            im = im.resize((640, 480), Image.LANCZOS)
        p = im.crop(zona)
        pezzi.append(p.resize((L, round(p.height * L / p.width)), Image.LANCZOS))
    tela = Image.new('RGB', (L, A), sfondo)
    y = max(0, (A - sum(p.height for p in pezzi)) // 2)
    for p in pezzi:
        tela.paste(p, (0, y))
        y += p.height
    tela.save(os.path.join(QUI, f'{nome}.png'), optimize=True)
    print(nome, 'vuoto sotto' if y < A else '')
