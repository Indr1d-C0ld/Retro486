#!/usr/bin/env bash
# Retro486 - app Android: una Trusted Web Activity (Bubblewrap) che apre il sito a schermo intero.
#
#   bash android/prepara.sh            genera il progetto Android in android/progetto (fuori da git)
#   bash android/prepara.sh --debug    ... e costruisce un APK di prova firmato con la chiave di debug
#
# L'indirizzo del sito viene da deploy/locale.env (R486_URL), come per la pubblicazione: nel repository
# c'è solo il modello android/twa-manifest.modello.json. La versione è quella di package.json, il codice
# di versione cresce con lei (0.9.0 -> 900). La build firmata per il rilascio la lancia chi ha la
# chiave: cd android/progetto && bubblewrap build (chiede le password della chiave).
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
source deploy/locale.env
[[ -n ${R486_URL:-} ]] || { echo "Manca R486_URL in deploy/locale.env" >&2; exit 1; }
[[ -f ~/Android/env.sh ]] && source ~/Android/env.sh
HOST=$(echo "$R486_URL" | sed -E 's#^https?://([^/]+).*#\1#')
VERSIONE=$(node -p "require('./package.json').version")
CODICE=$(node -p "const [a, b, c] = require('./package.json').version.split('.').map(Number); a * 10000 + b * 100 + c")
CHIAVE=${R486_CHIAVE_ANDROID:-$HOME/.android/retro486-firma.keystore}
ICONE=${R486_ICONE:-https://$HOST/retro486/assets/app}
OUT=android/progetto
mkdir -p "$OUT"
sed -e "s#__HOST__#$HOST#g" -e "s#__VERSIONE__#$VERSIONE#g" -e "s#__CHIAVE__#$CHIAVE#g" -e "s#__ICONE__#$ICONE#g" \
  -e "s#\"appVersionCode\": 0#\"appVersionCode\": $CODICE#" android/twa-manifest.modello.json > "$OUT/twa-manifest.json"
cd "$OUT"
# genera (o rigenera) il progetto Gradle dal twa-manifest.json, senza domande
bubblewrap update --skipVersionUpgrade --manifest=./twa-manifest.json
echo "Progetto Android in $OUT ($VERSIONE, codice $CODICE, sito https://$HOST/retro486/)"
if [[ ${1:-} == --debug ]]; then
  ./gradlew -q assembleDebug
  ls -la app/build/outputs/apk/debug/*.apk
  ./gradlew --stop >/dev/null 2>&1 || true
fi
