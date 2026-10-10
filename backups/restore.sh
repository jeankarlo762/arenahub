#!/bin/sh
# Uso: restore.sh <nome> <URL_DO_BANCO_DESTINO> [chave]
# Sem [chave], restaura o dump mais recente. Restaure primeiro num banco de teste!
set -eu
name="$1"; target="$2"; key="${3:-}"
export AWS_ACCESS_KEY_ID="$ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$SECRET_ACCESS_KEY" AWS_DEFAULT_REGION="${REGION:-auto}"
S3="aws --endpoint-url $ENDPOINT s3"
[ -n "$key" ] || key="$($S3 ls "s3://$BUCKET/$name/" | awk '{print $4}' | sort | tail -1)"
echo "Restaurando $key em destino..."
$S3 cp "s3://$BUCKET/$name/$key" /tmp/restore.dump --only-show-errors
pg_restore --clean --if-exists --no-owner --no-privileges -d "$target" /tmp/restore.dump
echo "ok"
