#!/bin/sh
# AppFactory - Image-Vorlage: Startskript. Wird im Projekt zu "docker-entrypoint.sh" (unveraendert uebernehmen; Datenpfad ueber DATA_DIR im Dockerfile).
# Unraid legt den appdata-Ordner als root an; ein chown im Image wirkt nicht auf Bind-Mounts. Deshalb: als root starten,
# Besitzer nur bei Bedarf anpassen, dann die App als PUID:PGID ausfuehren. PUID/PGID 0 wird abgelehnt (die App laeuft nie als root).
set -eu

DATA_DIR="${DATA_DIR:?DATA_DIR fehlt}"
mkdir -p "$DATA_DIR"
# Ohne eigenes JWT_SECRET wird beim ersten Start eines erzeugt und im Datenordner aufbewahrt
# (es verschluesselt auch die Ersetzungslisten: Datenordner mitsichern).
if [ -z "${JWT_SECRET:-}" ]; then
  [ -s "$DATA_DIR/jwt_secret" ] || (umask 077; head -c 48 /dev/urandom | base64 | tr -d '\n' > "$DATA_DIR/jwt_secret")
  JWT_SECRET="$(cat "$DATA_DIR/jwt_secret")"
  export JWT_SECRET
fi

# Container bereits ohne root gestartet (docker --user): nichts aendern
[ "$(id -u)" = "0" ] || exec "$@"

PUID="${PUID:-99}"
PGID="${PGID:-100}"
for wert in "$PUID" "$PGID"; do
  case "$wert" in
    ''|*[!0-9]*|0) echo "PUID und PGID muessen Zahlen groesser 0 sein." >&2; exit 1 ;;
  esac
done

if [ -n "$(find "$DATA_DIR" \( ! -user "$PUID" -o ! -group "$PGID" \) -print | head -n 1)" ]; then
  chown -R "$PUID:$PGID" "$DATA_DIR"
fi

exec gosu "$PUID:$PGID" "$@"
