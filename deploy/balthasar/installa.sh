#!/usr/bin/env bash
# Retro486 - prima installazione su Balthasar (da eseguire li', con sudo):
#   sudo bash ~/Claude/balthasar-retro486/installa.sh
# Crea la cartella del sito e quella dei dati, installa la configurazione di
# Apache e chiede la password per l'accesso (utente: admin, o RETRO486_UTENTE).
set -euo pipefail
QUI="$(cd "$(dirname "$0")" && pwd)"
SITO=/var/www/html/retro486
UTENTE=${RETRO486_UTENTE:-admin}
PROPRIETARIO=${SUDO_USER:-randolph}
[[ $EUID -eq 0 ]] || { echo "Va eseguito con sudo" >&2; exit 1; }

# il codice del sito lo scrive solo il proprietario; il gruppo www-data scrive solo in dati/
install -d -o "$PROPRIETARIO" -g www-data -m 2755 "$SITO"
install -d -o "$PROPRIETARIO" -g www-data -m 2775 "$SITO/dati" "$SITO/dati/dischi" "$SITO/dati/dischi/fabbrica" \
  "$SITO/dati/media" "$SITO/dati/nvr" "$SITO/dati/libreria" "$SITO/dati/pacchetti" "$SITO/dati/manuali" "$SITO/dati/manuali/riservati"

CONF=/etc/apache2/conf-available/retro486.conf
COPIA=""
if [[ -f $CONF ]]; then COPIA="$CONF.prima-di-retro486-$(date +%Y%m%d%H%M%S)"; cp -a "$CONF" "$COPIA"; fi
install -m 644 "$QUI/retro486.conf" "$CONF"

PW=/etc/apache2/.htpasswd-retro486
if [[ ! -f $PW ]]; then
  echo "Scegli la password dell'amministratore '$UTENTE' di Retro486 (serve solo per scrivere sul server):"
  htpasswd -B -c "$PW" "$UTENTE"
  chown root:www-data "$PW"; chmod 640 "$PW"
else
  echo "$PW esiste gia' (per cambiare password: sudo htpasswd -B $PW $UTENTE)"
fi

a2enmod -q headers deflate >/dev/null
a2enconf -q retro486
# Una configurazione che non passa il controllo non resta installata: al prossimo riavvio di Apache
# fermerebbe tutti i siti del server.
if ! apache2ctl configtest; then
  if [[ -n $COPIA ]]; then cp -a "$COPIA" "$CONF"; echo "Configurazione nuova NON valida: rimessa quella di prima ($COPIA)" >&2
  else a2disconf -q retro486; echo "Configurazione NON valida: disattivata" >&2; fi
  apache2ctl configtest || true
  exit 1
fi
systemctl reload apache2
echo "Fatto: sito in $SITO, servito sotto /retro486/ (pubblica i file da Melchior con deploy/pubblica.sh)"
