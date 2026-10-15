#!/usr/bin/env bash
# Aplica as migrations SQL pendentes da Prospecção num banco EXISTENTE, sem reset e sem perda de dados.
# Por que não `prisma migrate deploy`: o histórico de migrations do projeto NÃO se reaplica do zero (o banco nasceu com `db push`),
# e `npm start` usa `db push --accept-data-loss`. Aqui cada SQL pendente é aditivo e idempotente e roda numa ÚNICA transação:
# falhou = nada mudou. Depois confere com `prisma migrate diff` que o banco bate com o schema.
#
# Uso (com o backend PARADO e um backup feito — Railway > Postgres > Backups):
#   DATABASE_URL=postgresql://... prisma/apply-pending-migrations.sh --confirm-backup [--out-dir ./pre-migracao]
set -euo pipefail
cd "$(dirname "$0")/.."

CONFIRMED=0; OUT_DIR="./pre-migracao-$(date -u +%Y%m%dT%H%M%SZ)"
while [ $# -gt 0 ]; do case "$1" in
  --confirm-backup) CONFIRMED=1 ;;
  --out-dir) OUT_DIR="$2"; shift ;;
  *) echo "argumento desconhecido: $1" >&2; exit 2 ;;
esac; shift; done
[ "$CONFIRMED" = 1 ] || { echo "RECUSADO: confirme que o backup (pg_dump -Fc) foi feito: --confirm-backup" >&2; exit 2; }
: "${DATABASE_URL:?defina DATABASE_URL (o banco a atualizar)}"

# Migrations pendentes em relação ao banco de produção (histórico até 20260929130000), em ordem. Todas idempotentes.
PENDING=(
  20260930120000_add_website_decision
  20261001120000_investigation_queue_evidence
  20261002120000_eligibility_lease_tokens
  20261003120000_campaign_audience_legacy_block
  20261003130000_quota_config_fingerprint
  20261004120000_prospect_primary_type
)

PSQL=(psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1)

echo "[1/5] precondições"
command -v psql >/dev/null || { echo "psql não encontrado" >&2; exit 3; }
"${PSQL[@]}" -Atc "select 1" >/dev/null || { echo "não conectou em DATABASE_URL" >&2; exit 3; }
VER=$("${PSQL[@]}" -Atc "show server_version_num")
[ "$VER" -ge 130000 ] || { echo "PostgreSQL >= 13 é exigido (gen_random_uuid nativo); encontrado $VER" >&2; exit 3; }
for t in Prospect Campaign CampaignRecipient Nicho; do
  [ "$("${PSQL[@]}" -Atc "select to_regclass('public.\"$t\"') is not null")" = "t" ] || { echo "tabela \"$t\" não existe: este não é o banco de produção esperado" >&2; exit 3; }
done
echo "      Postgres $VER ok; tabelas base presentes"

echo "[2/5] snapshot do que a migration altera (para recuperação) em $OUT_DIR"
mkdir -p "$OUT_DIR"
"${PSQL[@]}" -c "\\copy (select \"id\",\"status\" from \"Campaign\" order by \"id\") to '$OUT_DIR/campaign-status-before.csv' csv header"
"${PSQL[@]}" -Atc "select count(*) from \"Prospect\"" > "$OUT_DIR/prospect-count-before.txt"

echo "[3/5] aplicando ${#PENDING[@]} migrations numa única transação (tudo ou nada)"
ARGS=()
for m in "${PENDING[@]}"; do
  [ -f "prisma/migrations/$m/migration.sql" ] || { echo "falta prisma/migrations/$m/migration.sql" >&2; exit 3; }
  ARGS+=(-f "prisma/migrations/$m/migration.sql")
done
# Gancho EXCLUSIVO do ensaio de falha (nunca definido em produção): SQL extra no fim da MESMA transação.
[ -n "${APPLY_EXTRA_SQL_FOR_REHEARSAL:-}" ] && ARGS+=(-f "$APPLY_EXTRA_SQL_FOR_REHEARSAL")
if ! "${PSQL[@]}" --single-transaction "${ARGS[@]}"; then
  echo "FALHOU: a transação foi desfeita (rollback); o banco continua exatamente como estava. Nada a recuperar." >&2
  exit 4
fi

echo "[4/5] conferindo o banco contra o schema do Prisma"
if ! npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code >/dev/null; then
  echo "ATENÇÃO: o banco ainda difere do schema (veja: npx prisma migrate diff --from-url \$DATABASE_URL --to-schema-datamodel prisma/schema.prisma --script)" >&2
  exit 5
fi

echo "[5/5] resumo"
"${PSQL[@]}" -Atc "select 'campanhas legacy_unverified: ' || count(*) from \"Campaign\" where \"publico\"='legacy_unverified'"
"${PSQL[@]}" -Atc "select 'campanhas pausadas pela migration: ' || count(*) from \"Campaign\" where \"publico\"='legacy_unverified' and \"status\"='PAUSED'"
echo "OK. Snapshot em $OUT_DIR. Revise as campanhas antigas e use POST /campaigns/:id/review-audience antes de reiniciá-las."
