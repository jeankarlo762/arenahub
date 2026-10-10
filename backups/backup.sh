#!/bin/sh
# Faz pg_dump de cada banco listado em TARGETS e envia ao bucket S3 do Railway.
# TARGETS="arenahub=ARENAHUB_DATABASE_URL crm=CRM_DATABASE_URL" (nome=NOME_DA_VARIAVEL)
# Retenção: todos os dumps por KEEP_DAILY_DAYS (7) + os de domingo por KEEP_WEEKLY_DAYS (28).
set -eu

: "${TARGETS:?defina TARGETS}"
: "${BUCKET:?}" "${ENDPOINT:?}" "${ACCESS_KEY_ID:?}" "${SECRET_ACCESS_KEY:?}"
export AWS_ACCESS_KEY_ID="$ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION="${REGION:-auto}"
S3="aws --endpoint-url $ENDPOINT s3"
DAILY="${KEEP_DAILY_DAYS:-7}"
WEEKLY="${KEEP_WEEKLY_DAYS:-28}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
now="$(date -u +%s)"
fail=0

for t in $TARGETS; do
  name="${t%%=*}"; var="${t#*=}"
  eval "url=\${$var:-}"
  if [ -z "$url" ]; then echo "[$name] variável $var vazia" >&2; fail=1; continue; fi

  file="/tmp/$name-$STAMP.dump"
  echo "[$name] pg_dump..."
  if ! pg_dump --format=custom --no-owner --no-privileges "$url" -f "$file"; then
    echo "[$name] FALHOU no pg_dump" >&2; fail=1; rm -f "$file"; continue
  fi
  # um dump quase vazio indica problema silencioso
  size="$(wc -c < "$file")"
  if [ "$size" -lt 1024 ]; then echo "[$name] dump suspeito ($size bytes)" >&2; fail=1; rm -f "$file"; continue; fi
  pg_restore --list "$file" >/dev/null || { echo "[$name] dump inválido" >&2; fail=1; rm -f "$file"; continue; }

  $S3 cp "$file" "s3://$BUCKET/$name/$name-$STAMP.dump" --only-show-errors || { echo "[$name] FALHOU upload" >&2; fail=1; rm -f "$file"; continue; }
  rm -f "$file"
  echo "[$name] enviado ($size bytes)"

  # retenção (só roda se o upload acima deu certo)
  $S3 ls "s3://$BUCKET/$name/" | awk '{print $4}' | while read -r key; do
    d="$(echo "$key" | sed -n "s/^$name-\([0-9]\{8\}\)-.*/\1/p")"
    [ -n "$d" ] || continue
    age=$(( (now - $(date -u -D %Y%m%d -d "$d" +%s)) / 86400 ))
    dow="$(date -u -D %Y%m%d -d "$d" +%u)"   # 7 = domingo
    if [ "$age" -gt "$WEEKLY" ] || { [ "$age" -gt "$DAILY" ] && [ "$dow" != 7 ]; }; then
      echo "[$name] removendo $key (${age}d)"
      $S3 rm "s3://$BUCKET/$name/$key" --only-show-errors
    fi
  done
done

exit "$fail"
