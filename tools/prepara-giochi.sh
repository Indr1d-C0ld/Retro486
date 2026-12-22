#!/usr/bin/env bash
# Retro486 - prepara i giochi DOS della libreria dagli archivi originali: li scompatta in
# media/giochi/orig, ne copia i file utili in media/giochi/dos/<GIOCO> (nomi 8.3) e crea il CD di
# Dreamweb. Da lì li prende tools/crea-disco.mjs. Gli archivi e i giochi non sono nel repository.
#
#   bash tools/prepara-giochi.sh ["/media/randolph/Data/Giochi DOS"]
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
ARCHIVI=${1:-/media/randolph/Data/Giochi DOS}
ORIG=media/giochi/orig; DOS=media/giochi/dos
mkdir -p "$ORIG" "$DOS"

scompatta() { # cartella archivio
  [[ -d $ORIG/$1 ]] && return 0
  [[ -f $ARCHIVI/$2 ]] || { echo "manca $ARCHIVI/$2" >&2; return 1; }
  7z x -y -bd -bso0 -o"$ORIG/$1" "$ARCHIVI/$2"
}
# copia i file di una cartella (non le sottocartelle) coi nomi in maiuscolo; gli altri argomenti sono da saltare
copia() { # sorgente destinazione [modelli...]
  local src=$1 dst=$2 f n m; shift 2
  mkdir -p "$dst"
  for f in "$src"/*; do
    [[ -f $f ]] || continue
    n=$(basename "$f"); n=${n^^}
    for m in "$@"; do [[ $n == $m ]] && continue 2; done
    cp -p "$f" "$dst/$n"
  done
}
albero() { # come copia, con le sottocartelle
  local d
  copia "$1" "$2"
  for d in "$1"/*/; do [[ -d $d ]] || continue; d=$(basename "$d"); albero "$1/$d" "$2/${d^^}"; done
}
nuovo() { rm -rf "${DOS:?}/$1"; mkdir -p "$DOS/$1"; }

scompatta desert   "It Came From the Desert.7z"
scompatta kots     "Knights of the Sky.7z"
scompatta simlife  "Sim Life.7z"
scompatta stunts   "Stunts.7z"
scompatta wolf3d   "Wolfenstein 3D.7z"
scompatta dreamweb "Dreamweb CD ITA v1.1.zip"
scompatta srod1    "Street Rod.zip"
scompatta srod2    "Street Rod 2.zip"

# la cartella 2 è un doppione; il salvataggio e dosbox.conf erano di chi ha fatto l'archivio
nuovo DESERT;  copia "$ORIG/desert/It Came From the Desert/desert" "$DOS/DESERT" 'DOSBOX*' ICFTD.SAV
nuovo KOTS;    copia "$ORIG/kots/Knightso/KOTS" "$DOS/KOTS" 'INSTALL*.BAT' START.BAT
nuovo SIMLIFE; albero "$ORIG/simlife/Sim Life" "$DOS/SIMLIFE"
nuovo WOLF3D;  copia "$ORIG/wolf3d/Wolf3D/WOLF3D/WOLF3D" "$DOS/WOLF3D" '*.ICO'

[[ -d $ORIG/stunts/x ]] || 7z x -y -bd -bso0 -o"$ORIG/stunts/x" "$ORIG/stunts/STUNTS.zip"
nuovo STUNTS;  copia "$ORIG/stunts/x" "$DOS/STUNTS" '*.ICO' '*.JPG' '*.HTM' START.EXE
sed 's/\r$//; s/$/\r/' "$ORIG/stunts/copy_prot.txt" > "$DOS/STUNTS/CODICI.TXT"

# i due Street Rod sono immagini di un piccolo hard disk
for n in 1 2; do
  [[ -d $ORIG/srod$n/x ]] || 7z x -y -bd -bso0 -o"$ORIG/srod$n/x" "$ORIG/srod$n/"*.img
  nuovo SROD$n; copia "$ORIG/srod$n/x" "$DOS/SROD$n" CG.NFO
done

# Dreamweb gira dal CD (D:). Restano fuori la traccia audio dell'album (WAV e FLAC) e DREAMWEB.P01/P02,
# 116 MB che il programma non apre mai
CD=media/giochi/dreamweb-cd; rm -rf "$CD"; mkdir -p "$CD"
copia "$ORIG/dreamweb" "$CD" '*.WAV' '*.FLAC' '*.P01' '*.P02'
copia "$ORIG/dreamweb/SPEECH" "$CD/SPEECH"
mkdir -p data/media; python3 -I tools/crea-iso.py DREAMWEB "$CD" data/media/dreamweb.iso

# La cartella su C: ha il programma, i salvataggi e INSTALL.DAT, il file che scriveva l'installatore: la
# lettera dell'unità dei dati. Senza, il gioco aspetta per sempre un tasto a schermo nero.
nuovo DREAMWEB; cp -p "$CD/DREAMWEB.EXE" "$DOS/DREAMWEB/"; printf 'D' > "$DOS/DREAMWEB/INSTALL.DAT"

du -sh "$DOS"/*
