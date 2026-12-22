#!/usr/bin/env bash
# Retro486 - build di rilascio dell'app Android, con la versione di package.json.
#
#   bash android/rilascia.sh            rigenera il progetto, compila, firma e controlla
#   bash android/rilascia.sh --firma    solo firma e controllo dell'APK già compilato
#
# Esce android/progetto/Retro486-Android-<versione>.apk. La password della chiave la chiede apksigner: non passa
# da qui e non si salva. La 0.9.1 uscì con dentro «0.9.0» perché il progetto non era stato rigenerato:
# per questo si riparte sempre da prepara.sh, e un APK con la versione sbagliata non si firma.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
[[ -f ~/Android/env.sh ]] && source ~/Android/env.sh
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
VERSIONE=$(node -p "require('./package.json').version")
CODICE=$(node -p "const [a, b, c] = require('./package.json').version.split('.').map(Number); a * 10000 + b * 100 + c")
CHIAVE=${R486_CHIAVE_ANDROID:-$HOME/.android/retro486-firma.keystore}
GREZZO=android/progetto/app/build/outputs/apk/release/app-release-unsigned.apk
FINALE=android/progetto/Retro486-Android-$VERSIONE.apk

if [[ ${1:-} != --firma ]]; then
  bash android/prepara.sh
  (cd android/progetto && ./gradlew -q assembleRelease && { ./gradlew --stop >/dev/null 2>&1 || true; })
fi

controlla() {   # la versione dentro l'APK deve essere quella di package.json
  local dentro   # in una variabile: con pipefail, grep -q che chiude prima farebbe fallire aapt2
  dentro=$("$BT/aapt2" dump badging "$1" 2>/dev/null) || true
  [[ $dentro == *"versionCode='$CODICE' versionName='$VERSIONE'"* ]] \
    || { echo "$1 non è la $VERSIONE (codice $CODICE): lancia android/rilascia.sh senza --firma" >&2; exit 1; }
}
controlla "$GREZZO"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
"$BT/zipalign" -f -p 4 "$GREZZO" "$TMP/allineato.apk"
firmato=
for n in 1 2 3; do
  if "$BT/apksigner" sign --ks "$CHIAVE" --ks-key-alias retro486 --v4-signing-enabled false \
      --out "$TMP/firmato.apk" "$TMP/allineato.apk" 2>"$TMP/errore"; then firmato=1; break; fi
  if grep -qi "password was incorrect\|BadPadding\|UnrecoverableKey" "$TMP/errore"; then
    echo "Password sbagliata (tentativo $n di 3)." >&2
  else cat "$TMP/errore" >&2; break; fi
done
[[ $firmato ]] || { echo "APK non firmato: niente è cambiato." >&2; exit 1; }
"$BT/apksigner" verify "$TMP/firmato.apk"
controlla "$TMP/firmato.apk"
mv "$TMP/firmato.apk" "$FINALE"
echo "Pronto: $FINALE ($VERSIONE, codice $CODICE)"
sha256sum "$FINALE"
