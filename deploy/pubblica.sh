#!/usr/bin/env bash
# =============================================================================
# Retro486 - build e pubblicazione su Balthasar sotto /retro486/.
#
#   bash deploy/pubblica.sh            # build + rsync del sito
#   bash deploy/pubblica.sh --prova    # build e rsync a secco (--dry-run)
#   ... --senza-mt32                     # pubblica anche senza le ROM della Roland MT-32
#
# Non tocca dati/ (hard disk, profili, supporti salvati dal portale): per quelli
# c'e' deploy/pubblica-dati.sh.
# Prima volta: copia l'installatore su Balthasar e lancialo con sudo:
#   bash deploy/pubblica.sh --installatore
#   ssh -t balthasar sudo bash ~/Claude/balthasar-retro486/installa.sh
# =============================================================================
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."

# impostazioni locali (indirizzo del sito, host ssh): deploy/locale.env, fuori da git; vedi locale.env.esempio
[[ -f deploy/locale.env ]] && source deploy/locale.env
HOST=${R486_HOST:-balthasar}
DEST=${R486_DEST:-/var/www/html/retro486}
URL=${R486_URL:-}

if [[ ${1:-} == --installatore ]]; then
  ssh "$HOST" 'mkdir -p ~/Claude/balthasar-retro486'
  rsync -a deploy/balthasar/ "$HOST:Claude/balthasar-retro486/"
  echo "Copiato in $HOST:~/Claude/balthasar-retro486/ - ora: ssh -t $HOST sudo bash ~/Claude/balthasar-retro486/installa.sh"
  exit 0
fi
DRY=""; [[ ${1:-} == --prova ]] && DRY="--dry-run"
SENZA_MT32=""; [[ " $* " == *" --senza-mt32 "* ]] && SENZA_MT32=1

echo "== build =="
bash tools/costruisci.sh
COMMIT=$(node -p "require('./dist/version.json').commit")
[[ $(node -p "require('./dist/version.json').dirty") == true ]] && echo "ATTENZIONE: modifiche non committate, version.json dice $COMMIT ma il sito non coincide con quel commit" >&2
# senza le ROM della MT-32 i profili MT-32/CM-32L non suonano, e --delete le toglierebbe dal server
if [[ -z $SENZA_MT32 && ! -f dist/roms/sound/mt32/MT32_CONTROL.ROM ]]; then
  echo "Mancano le ROM della MT-32 in dist/roms/sound: pubblicazione fermata (MT32_ROMS, oppure --senza-mt32)" >&2; exit 1
fi

# --delete su una cartella sbagliata (un errore in locale.env) cancellerebbe un altro sito: la
# destinazione deve essere quella di Retro486 (version.json suo) o una cartella retro486 nuova
if ! ssh "$HOST" "if [ -f '$DEST/version.json' ]; then grep -q '\"name\":\"Retro486\"' '$DEST/version.json'; else [ \"\$(basename '$DEST')\" = retro486 ]; fi"; then
  echo "$HOST:$DEST non sembra la cartella di Retro486: pubblicazione fermata" >&2; exit 1
fi

echo "== rsync verso $HOST:$DEST =="
# codice scrivibile solo dal proprietario; dati/ (esclusa) resta del gruppo www-data
rsync -rlptz --delete --delay-updates $DRY \
  --chmod=D2755,F0644 \
  --exclude '/dati' --exclude '.DS_Store' \
  dist/ "$HOST:$DEST/"

[[ -n $DRY ]] && exit 0
[[ -n $URL ]] || { echo "   verifica saltata: manca R486_URL (deploy/locale.env)"; exit 0; }
echo "== verifica =="
# Nessuna richiesta di verifica può scrivere: la prova di scrittura manda un corpo non valido e
# senza X-Retro486, quindi anche un server che la lasciasse passare risponderebbe con un errore.
problemi=()
code=$(curl -s -o /dev/null -w '%{http_code}' "$URL" || echo 000)
[[ $code == 200 ]] || problemi+=("pagina: HTTP $code invece di 200")
ver=$(curl -s "${URL}version.json" | node -pe 'JSON.parse(require("fs").readFileSync(0)).commit' 2>/dev/null || echo "?")
[[ $ver == "$COMMIT" ]] || problemi+=("version.json dal sito: commit $ver invece di $COMMIT")
scrivi=$(curl -s -o /dev/null -w '%{http_code}' -X PUT --data 'x' "${URL}api/profili.php" || echo 000)
[[ $scrivi == 401 ]] || problemi+=("scrittura senza password: HTTP $scrivi invece di 401")
copia=$(curl -s -o /dev/null -w '%{http_code}' -I "${URL}dati/dischi/c.img.gz.1" || echo 000)
[[ $copia == 401 ]] || problemi+=("copie dell'hard disk: HTTP $copia invece di 401")
coep=$(curl -s -I "$URL" | tr -d '\r' | grep -ci '^cross-origin-embedder-policy: require-corp' || true)
[[ $coep == 1 ]] || problemi+=("manca Cross-Origin-Embedder-Policy: require-corp")
guida=$(curl -s -o /dev/null -w '%{http_code}' "${URL}manuali/kots.it.md.txt" || echo 000)
[[ $guida == 200 ]] || problemi+=("guide rapide: HTTP $guida invece di 200")
riserv=$(curl -s -o /dev/null -w '%{http_code}' "${URL}dati/manuali/riservati/indice.json" || echo 000)
[[ $riserv == 401 ]] || problemi+=("manuali riservati: HTTP $riserv invece di 401")
conf_l=$(sha256sum deploy/balthasar/retro486.conf | cut -c1-16)
conf_s=$(ssh "$HOST" "sha256sum /etc/apache2/conf-available/retro486.conf 2>/dev/null" | cut -c1-16)
[[ $conf_l == "$conf_s" ]] || problemi+=("la configurazione di Apache sul server non è quella del repository: bash deploy/pubblica.sh --installatore, poi l'installatore con sudo")
echo "   $URL -> pagina $code, commit $ver, scrittura senza password $scrivi, copie del disco $copia"
if (( ${#problemi[@]} )); then
  printf '   VERIFICA NON RIUSCITA: %s\n' "${problemi[@]}" >&2
  exit 1
fi
echo "   PUBBLICATO: $COMMIT, sito aperto, scritture e copie del disco solo per l'admin"
