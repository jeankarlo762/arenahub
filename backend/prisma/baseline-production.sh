#!/usr/bin/env bash
# Passa um banco que nasceu com `prisma db push` para o histórico de migrations (baseline).
# Roda UMA vez em cada ambiente (development e produção), com backup feito antes.
#
# O que faz:
#   1. Confere que o banco já bate com prisma/schema.prisma (nada a criar ou apagar). Se não bater, para
#      e mostra a diferença: nada é alterado.
#   2. Apaga o histórico antigo da tabela _prisma_migrations (as 39 migrations antigas, que não
#      recriam o banco do zero; os arquivos ficam em prisma/migrations-legacy/).
#   3. Marca a migration 20261208000000_baseline como já aplicada (não roda o SQL: o banco já está assim).
# Depois disso o start pode trocar `prisma db push` por `prisma migrate deploy`.
#
# Uso: DATABASE_URL=postgresql://... prisma/baseline-production.sh --confirm-backup
set -euo pipefail
cd "$(dirname "$0")/.."

BASELINE=20261208000000_baseline
[ "${1:-}" = "--confirm-backup" ] || { echo "RECUSADO: faça o backup (Railway > Postgres > Backups) e rode com --confirm-backup" >&2; exit 2; }
: "${DATABASE_URL:?defina DATABASE_URL (o banco a passar para migrations)}"
command -v psql >/dev/null || { echo "psql não encontrado" >&2; exit 3; }

echo "[1/3] o banco bate com o schema?"
if ! npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code >/dev/null; then
  echo "O banco NÃO bate com prisma/schema.prisma. Diferença (SQL que faltaria rodar):" >&2
  npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script >&2
  echo "Nada foi alterado. Resolva a diferença antes do baseline." >&2
  exit 4
fi

echo "[2/3] limpando o histórico antigo de _prisma_migrations"
psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -c 'DELETE FROM "_prisma_migrations"' 2>/dev/null || echo "(tabela _prisma_migrations não existia)"

echo "[3/3] marcando $BASELINE como aplicada"
npx prisma migrate resolve --applied "$BASELINE"
npx prisma migrate status
echo "Pronto. Próximo deploy pode usar: prisma migrate deploy"
