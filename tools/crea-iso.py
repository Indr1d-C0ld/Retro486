#!/usr/bin/env python3
"""Retro486 - crea un'immagine CD ISO 9660 (livello 1, nomi 8.3) da una cartella, con le sottocartelle.

    python3 tools/crea-iso.py ETICHETTA CARTELLA OUT.iso

È il minimo che serve a MSCDEX: descrittore primario, tabelle dei percorsi, directory. Niente Joliet
né Rock Ridge. La data dei file è quella che hanno sul disco.
"""
import os, re, struct, sys, time

SETTORE = 2048
NOME = re.compile(r"^[A-Z0-9_!#$%&'()@^`{}~-]{1,8}(\.[A-Z0-9_!#$%&'()@^`{}~-]{1,3})?$")

both16 = lambda v: struct.pack('<H', v) + struct.pack('>H', v)
both32 = lambda v: struct.pack('<I', v) + struct.pack('>I', v)
settori = lambda n: (n + SETTORE - 1) // SETTORE


def record(lba, dim, nome, cartella, t):
    pari = 33 + len(nome) + (1 - len(nome) % 2)
    r = bytes([pari, 0]) + both32(lba) + both32(dim)
    r += bytes([t.tm_year - 1900, t.tm_mon, t.tm_mday, t.tm_hour, t.tm_min, t.tm_sec, 0])
    r += bytes([2 if cartella else 0, 0, 0]) + both16(1) + bytes([len(nome)]) + nome
    return r + b'\0' * (pari - len(r))


def impacca(records):
    """I record di directory non possono stare a cavallo di due settori."""
    d = b''
    for r in records:
        resto = SETTORE - len(d) % SETTORE
        if len(r) > resto:
            d += b'\0' * resto
        d += r
    return d + b'\0' * (-len(d) % SETTORE)


class Cartella:
    def __init__(self, percorso, nome, padre):
        self.percorso, self.nome, self.padre = percorso, nome, padre or self
        self.t = time.localtime(os.path.getmtime(percorso))
        self.file, self.sotto = [], []
        for n in sorted(os.listdir(percorso), key=str.upper):
            p, su = os.path.join(percorso, n), n.upper()
            if not NOME.match(su):
                raise SystemExit(f'nome non 8.3: {p}')
            if os.path.isdir(p):
                self.sotto.append(Cartella(p, su, self))
            else:
                iso = (su if '.' in su else su + '.') + ';1'
                self.file.append([p, iso.encode('ascii'), os.path.getsize(p), 0])

    def records(self):
        voci = [(f[1], record(f[3], f[2], f[1], False, time.localtime(os.path.getmtime(f[0])))) for f in self.file]
        voci += [(s.nome.encode(), record(s.lba, s.dim, s.nome.encode('ascii'), True, s.t)) for s in self.sotto]
        voci.sort(key=lambda v: v[0])
        return [record(self.lba, self.dim, b'\0', True, self.t),
                record(self.padre.lba, self.padre.dim, b'\1', True, self.t)] + [v[1] for v in voci]


def main():
    etichetta, radice, out = sys.argv[1:4]
    base = Cartella(radice, '', None)
    tutte = [base]                      # in ampiezza, come vuole la tabella dei percorsi
    for c in tutte:
        tutte.extend(c.sotto)
    for c in tutte:
        c.lba = c.dim = 0
    for c in tutte:
        c.dim = len(impacca(c.records()))

    def tabella(formato):
        t = b''
        for c in tutte:
            n = c.nome.encode('ascii') or b'\0'
            t += bytes([len(n), 0]) + struct.pack(formato + 'IH', c.lba, tutte.index(c.padre) + 1) + n + b'\0' * (len(n) % 2)
        return t
    dim_tab = len(tabella('<'))
    lba_l = 18
    lba_m = lba_l + settori(dim_tab)
    lba = lba_m + settori(dim_tab)
    for c in tutte:
        c.lba = lba
        lba += settori(c.dim)
    for c in tutte:
        for f in c.file:
            f[3] = lba
            lba += settori(f[2])

    ora = time.strftime('%Y%m%d%H%M%S00').encode('ascii') + b'\0'
    nulla = b'0' * 16 + b'\0'
    pvd = b'\x01CD001\x01\0' + b' ' * 32 + etichetta.upper()[:32].ljust(32).encode('ascii') + b'\0' * 8
    pvd += both32(lba) + b'\0' * 32 + both16(1) + both16(1) + both16(SETTORE) + both32(dim_tab)
    pvd += struct.pack('<II', lba_l, 0) + struct.pack('>II', lba_m, 0)
    pvd += record(base.lba, base.dim, b'\0', True, base.t)
    pvd += b' ' * (128 * 4 + 37 * 3) + ora + ora + nulla + nulla + b'\x01\0'
    with open(out, 'wb') as o:
        def scrivi(settore, dati):
            o.seek(settore * SETTORE)
            o.write(dati)
        scrivi(16, pvd.ljust(SETTORE, b'\0'))
        scrivi(17, b'\xffCD001\x01'.ljust(SETTORE, b'\0'))
        scrivi(lba_l, tabella('<'))
        scrivi(lba_m, tabella('>'))
        for c in tutte:
            scrivi(c.lba, impacca(c.records()))
            for f in c.file:
                with open(f[0], 'rb') as i:
                    scrivi(f[3], i.read())
        o.truncate(lba * SETTORE)
    print(f'{out}: {sum(len(c.file) for c in tutte)} file, {lba * SETTORE / 1048576:.1f} MB')


if __name__ == '__main__':
    main()
