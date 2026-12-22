#!/usr/bin/env bash
# Retro486 - invia a Balthasar i dati iniziali preparati con tools/prepara-dati.sh:
# hard disk C: compresso e sua copia di fabbrica, libreria, supporti, pacchetti.
#
#   bash deploy/pubblica-dati.sh             # solo i file che sul server mancano
#   bash deploy/pubblica-dati.sh --forza     # sovrascrive anche l'hard disk del server
#   bash deploy/pubblica-dati.sh --fabbrica  # aggiorna anche la copia di fabbrica dell'hard disk
#
# Senza --forza l'hard disk del server non viene mai sostituito: puo' contenere
# quello che hai salvato dal portale. Senza --fabbrica la copia di fabbrica resta quella che c'e'.
# Prima di sostituire l'uno o l'altra ne resta una copia *.prima-di-forza-<data> (solo per l'admin).
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
[[ -f deploy/locale.env ]] && source deploy/locale.env
HOST=${R486_HOST:-balthasar}
DEST=${R486_DEST:-/var/www/html/retro486}/dati
FORZA=""; FABBRICA=""
for a in "$@"; do
  case $a in
    --forza) FORZA=1 ;;
    --fabbrica) FABBRICA=1 ;;
    *) echo "Opzione sconosciuta: $a" >&2; exit 1 ;;
  esac
done

# Copia di sicurezza sul server prima di sostituire un disco: se non riesce ci si ferma.
copia_sul_server() {
  ssh "$HOST" "cd '$1' && if [ -f c.img.gz ]; then cp -a c.img.gz c.img.gz.prima-di-forza-\$(date +%Y%m%d%H%M%S); fi" \
    || { echo "Copia di sicurezza di $1/c.img.gz non riuscita: mi fermo" >&2; exit 1; }
}

[[ -f data/dischi/c.img.gz ]] || { echo "Manca data/dischi/c.img.gz: node tools/crea-disco.mjs && bash tools/prepara-dati.sh" >&2; exit 1; }
OPZ=(-rltz --chmod=D2775,F0664)
rsync "${OPZ[@]}" data/libreria.json "$HOST:$DEST/"
# copertine dei giochi di serie; quelle delle schede degli utenti (u*.*) restano come sono
[[ -d data/libreria ]] && rsync "${OPZ[@]}" --exclude 'u*' data/libreria/ "$HOST:$DEST/libreria/"
rsync "${OPZ[@]}" --ignore-existing --exclude etichette.json data/media/ "$HOST:$DEST/media/"

# Manuali: quelli caricati dal portale (u*, indice-utente.json) restano come sono. I riservati partono
# solo se il server chiede davvero la password per quella cartella: altrimenti sarebbero pubblici.
if [[ -d data/manuali ]]; then
  rsync "${OPZ[@]}" --exclude /riservati --exclude 'u*' --exclude indice-utente.json data/manuali/ "$HOST:$DEST/manuali/"
  chiuso=$([[ -n ${R486_URL:-} ]] && curl -s -o /dev/null -w '%{http_code}' "${R486_URL%/}/dati/manuali/riservati/prova" || echo 000)
  if [[ $chiuso == 401 ]]; then
    rsync "${OPZ[@]}" --exclude 'u*' --exclude indice-utente.json data/manuali/riservati/ "$HOST:$DEST/manuali/riservati/"
  else
    echo "attenzione: dati/manuali/riservati/ non chiede la password (HTTP $chiuso): i documenti riservati NON sono stati inviati." >&2
    echo "            Installa la configurazione di Apache (bash deploy/pubblica.sh --installatore) e rilancia." >&2
  fi
fi

# Etichette dei supporti: si aggiungono quelle che sul server mancano. Quelle date dal portale, o
# di supporti che su questo computer non ci sono, restano.
if [[ -f data/media/etichette.json ]]; then
  server=$(ssh "$HOST" "cat '$DEST/media/etichette.json' 2>/dev/null || echo '{}'")
  unite=$(SERVER="$server" node -e '
    const s = JSON.parse(process.env.SERVER || "{}"), l = JSON.parse(require("fs").readFileSync("data/media/etichette.json", "utf8"));
    if (typeof s !== "object" || Array.isArray(s)) process.exit(1);
    process.stdout.write(JSON.stringify({ ...l, ...s }, null, 4) + "\n");') \
    || { echo "attenzione: etichette.json sul server illeggibile, non lo tocco" >&2; unite=""; }
  if [[ -n $unite ]]; then
    printf '%s' "$unite" | ssh "$HOST" "cat > '$DEST/media/.etichette-nuove' && chmod 664 '$DEST/media/.etichette-nuove' && mv '$DEST/media/.etichette-nuove' '$DEST/media/etichette.json'"
  fi
fi

if [[ -n $FORZA ]]; then
  copia_sul_server "$DEST/dischi"
  rsync "${OPZ[@]}" data/dischi/c.img.gz data/dischi/c.json "$HOST:$DEST/dischi/"
else
  rsync "${OPZ[@]}" --ignore-existing data/dischi/c.img.gz data/dischi/c.json "$HOST:$DEST/dischi/"
fi
# copia di fabbrica dell'hard disk: sostituita solo con --fabbrica
if [[ -f data/dischi/fabbrica/c.img.gz ]]; then
  if [[ -n $FABBRICA ]]; then
    ssh "$HOST" "mkdir -p -m 2775 '$DEST/dischi/fabbrica'"
    copia_sul_server "$DEST/dischi/fabbrica"
    rsync "${OPZ[@]}" data/dischi/fabbrica/ "$HOST:$DEST/dischi/fabbrica/"
  else
    rsync "${OPZ[@]}" --ignore-existing data/dischi/fabbrica/ "$HOST:$DEST/dischi/fabbrica/"
  fi
fi
# pacchetti: Windows 3.11 (tools/win311/) e un pacchetto per gioco (tools/pacchetti-giochi.mjs)
ssh "$HOST" "mkdir -p -m 2775 $DEST/pacchetti"
for f in data/pacchetti/windows311.zip $(node -p 'require("./tools/libreria.json").voci.map((v) => "data/pacchetti/" + v.id + ".zip").join(" ")'); do
  if [[ -f $f ]]; then rsync "${OPZ[@]}" "$f" "$HOST:$DEST/pacchetti/"; fi
done

# La libreria di serie e i giochi degli hard disk del server devono andare d'accordo: un gioco che
# manca lo si installa dalla Libreria (pacchetto), ma va saputo.
giochi_server=$(ssh "$HOST" "cat '$DEST/dischi/c.json' 2>/dev/null || echo '{}'")
mancanti=$(GS="$giochi_server" node -e '
  const g = JSON.parse(process.env.GS || "{}").giochi || [];
  console.log(require("./tools/libreria.json").voci.map((v) => v.id).filter((id) => !g.includes(id)).join(" "));' 2>/dev/null || true)
if [[ -n $mancanti ]]; then
  echo "attenzione: l'hard disk del server non contiene questi giochi della libreria: $mancanti" >&2
  echo "            (i visitatori li installano dalla Libreria; per sostituire il disco: --forza e/o --fabbrica)" >&2
fi

ssh "$HOST" "ls -la $DEST $DEST/dischi $DEST/dischi/fabbrica $DEST/pacchetti $DEST/media 2>&1" || true
