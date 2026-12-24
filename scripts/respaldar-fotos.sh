#!/usr/bin/env bash
# Descarga las fotos de las órdenes a la carpeta indicada.
# Uso: DB_URL=… SUPABASE_URL=… SUPABASE_KEY=<llave pública> scripts/respaldar-fotos.sh <carpeta> <todas|días>
set -euo pipefail
dest=$1 alcance=$2
desde="-infinity"
[ "$alcance" = todas ] || desde=$(date -u -d "$alcance days ago" +%FT%TZ)
# La dirección se separa en partes y nunca se le pasa completa a psql: si la contraseña trae símbolos como «@»,
# psql la corta mal y la muestra en el error, y estos registros son públicos.
url=$(printf %s "$DB_URL" | tr -d '\r\n' | sed -E "s/^[[:space:]\"']+//; s/[[:space:]\"']+\$//")
unset DB_URL
[[ $url =~ ^postgres(ql)?://([^:/@]+):(.*)@([^@:/]+):([0-9]+)/([^?]*) ]] || { echo "La dirección de la BD no tiene el formato esperado"; exit 1; }
decodificar() { local v=${1//\\/\\\\}; [[ $v =~ %[0-9A-Fa-f]{2} ]] && v=$(sed -E 's/%([0-9A-Fa-f]{2})/\\x\1/g' <<< "$v"); printf '%b' "$v"; }
PGUSER=${BASH_REMATCH[2]} PGHOST=${BASH_REMATCH[4]} PGPORT=${BASH_REMATCH[5]} PGDATABASE=${BASH_REMATCH[6]:-postgres}
PGPASSWORD=$(decodificar "${BASH_REMATCH[3]}")
export PGUSER PGPASSWORD PGHOST PGPORT PGDATABASE
unset url
sql() { psql -X -q -At -v ON_ERROR_STOP=1 "$@"; }

token=$(openssl rand -hex 32)
hash=$(printf %s "$token" | sha256sum | cut -d' ' -f1)
trap 'sql -c "delete from private.backup_tokens where hash = '"'$hash'"' or expires_at < now()" || true' EXIT
sql -c "insert into private.backup_tokens values ('$hash', now() + interval '20 minutes')"

mkdir -p "$dest"
lista=$(mktemp)
sql -c "select name from storage.objects where bucket_id = 'order-photos' and created_at >= '$desde' order by name" > "$lista"

bajar() {
  mkdir -p "$DEST/$(dirname "$1")"
  curl -sS --fail --retry 3 --max-time 60 -o "$DEST/$1" "$SUPABASE_URL/storage/v1/object/authenticated/order-photos/$1" \
    -H "apikey: $SUPABASE_KEY" -H "Authorization: Bearer $SUPABASE_KEY" -H "x-backup-token: $TOKEN"
  [ "$(head -c2 "$DEST/$1" | od -An -tx1 | tr -d ' ')" = ffd8 ] || { echo "No es una foto: $1"; return 1; }
}
export -f bajar
export DEST=$dest TOKEN=$token SUPABASE_URL SUPABASE_KEY
xargs -r -P 4 -I{} bash -c 'bajar "$1"' _ {} < "$lista"

esperadas=$(wc -l < "$lista"); bajadas=$(find "$dest" -name '*.jpg' | wc -l)
echo "Fotos respaldadas: $bajadas de $esperadas ($alcance)"
[ "$bajadas" -eq "$esperadas" ]
