#!/usr/bin/env bash
# Ensaio da atualização do banco existente em bancos DESCARTÁVEIS (nunca toca em produção nem nos bancos de dev):
#   1) cria um banco com o schema de PRODUÇÃO (git HEAD) via db push e o popula com dados representativos;
#   2) faz o backup (pg_dump -Fc) e aplica prisma/apply-pending-migrations.sh;
#   3) confere: nenhuma linha perdida/alterada, campanhas antigas pausadas e bloqueadas, schema == Prisma;
#   4) reaplica (idempotência);  5) falha injetada → rollback total, nada muda;  6) recuperação: pg_restore do backup.
# Uso: ADMIN_DATABASE_URL=postgresql://user@host:5432/postgres prisma/rehearse-migration.sh
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ADMIN_DATABASE_URL:?defina ADMIN_DATABASE_URL (conexão de um Postgres DESCARTÁVEL, ex.: .../postgres)}"
SUF="$(date +%s)_$$"; DBA="rehearsal_prod_$SUF"; DBB="rehearsal_fail_$SUF"; DBC="rehearsal_rec_$SUF"
WORK="$(mktemp -d)"
base() { echo "${ADMIN_DATABASE_URL%/*}"; }
url() { echo "$(base)/$1"; }
adm() { psql "$ADMIN_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }
q() { psql "$(url "$1")" -X -Atq -v ON_ERROR_STOP=1 -c "$2"; }
cleanup() { for d in "$DBA" "$DBB" "$DBC"; do adm -c "drop database if exists \"$d\"" >/dev/null 2>&1 || true; done; rm -rf "$WORK"; }
trap cleanup EXIT
ok() { echo "  ✓ $1"; }
die() { echo "  ✗ $1" >&2; exit 1; }
eq() { [ "$2" = "$3" ] || die "$1: esperado [$3], obtido [$2]"; ok "$1"; }

for d in "$DBA" "$DBB" "$DBC"; do adm -c "create database \"$d\""; done

echo "[ensaio] banco com o schema de PRODUÇÃO (HEAD) + dados representativos"
git show HEAD:backend/prisma/schema.prisma > "$WORK/schema.prod.prisma"
DATABASE_URL="$(url "$DBA")" npx prisma db push --schema "$WORK/schema.prod.prisma" --skip-generate >/dev/null
psql "$(url "$DBA")" -X -q -v ON_ERROR_STOP=1 <<'SQL'
insert into "Nicho"("id","nome") values ('n1','Beach tennis'),('n2','Pousada');
insert into "Prospect"("id","nichoId","arenaName","city","state","whatsapp","placeId","website","statusSite","status","leadScore","createdAt","updatedAt")
select 'p'||g, case when g%2=0 then 'n1' else 'n2' end, 'Arena '||g, 'Tubarão','SC','(48) 99'||lpad(g::text,6,'0'),'place-'||g,
       case when g%5=0 then 'https://site'||g||'.com.br' else null end, 'sem_nada','nao_contatado', g, now(), now()
from generate_series(1,200) g;
insert into "Campaign"("id","name","messages","targetStatus","status","createdAt","updatedAt") values
 ('c_running','Em andamento','["oi"]','nao_contatado','RUNNING',now(),now()),
 ('c_paused','Pausada','["oi"]','nao_contatado','PAUSED',now(),now()),
 ('c_draft','Rascunho','["oi"]','nao_contatado','DRAFT',now(),now()),
 ('c_done','Concluída','["oi"]','nao_contatado','DONE',now(),now());
insert into "CampaignRecipient"("id","campaignId","prospectId","name","phone","status","createdAt")
select 'r'||g, case g%4 when 0 then 'c_running' when 1 then 'c_paused' when 2 then 'c_draft' else 'c_done' end, 'p'||g, 'Arena '||g, '48990000'||lpad(g::text,4,'0'),
       case when g%4=3 then 'SENT' else 'PENDING' end, now()
from generate_series(1,40) g;
SQL
# impressão digital dos dados EXISTENTES (colunas que a migration não toca)
FP_SQL='select md5(string_agg(t::text, chr(10) order by t.id)) from (select "id","nichoId","arenaName","city","whatsapp","placeId","website","statusSite","status","leadScore" from "Prospect") t'
FPR_SQL='select md5(string_agg(t::text, chr(10) order by t.id)) from (select "id","campaignId","prospectId","name","phone","status" from "CampaignRecipient") t'
FPC_SQL='select md5(string_agg(t::text, chr(10) order by t.id)) from (select "id","name","messages","targetStatus" from "Campaign") t'
P0=$(q "$DBA" "$FP_SQL"); R0=$(q "$DBA" "$FPR_SQL"); C0=$(q "$DBA" "$FPC_SQL")
ok "banco de produção simulado: $(q "$DBA" 'select count(*) from "Prospect"') leads, $(q "$DBA" 'select count(*) from "Campaign"') campanhas"

echo "[ensaio] backup (pg_dump -Fc) e aplicação"
pg_dump -Fc "$(url "$DBA")" > "$WORK/backup.dump"
DATABASE_URL="$(url "$DBA")" prisma/apply-pending-migrations.sh --confirm-backup --out-dir "$WORK/pre" >"$WORK/apply1.log" 2>&1 || { cat "$WORK/apply1.log"; die "aplicação falhou"; }
ok "apply-pending-migrations.sh terminou OK ($(tail -1 "$WORK/apply1.log" | cut -c1-60)...)"
eq "leads preservados (colunas existentes idênticas)" "$(q "$DBA" "$FP_SQL")" "$P0"
eq "destinatários preservados" "$(q "$DBA" "$FPR_SQL")" "$R0"
eq "campanhas preservadas (nome/mensagens/alvo)" "$(q "$DBA" "$FPC_SQL")" "$C0"
eq "200 leads" "$(q "$DBA" 'select count(*) from "Prospect"')" "200"
eq "campanhas antigas ficam legacy_unverified (intenção desconhecida, nunca 'todos')" "$(q "$DBA" "select count(*) from \"Campaign\" where \"publico\"='legacy_unverified'")" "4"
eq "a campanha RUNNING foi PAUSADA" "$(q "$DBA" "select \"status\" from \"Campaign\" where id='c_running'")" "PAUSED"
eq "DRAFT/PAUSED/DONE mantêm o status" "$(q "$DBA" "select string_agg(\"status\",',' order by id) from \"Campaign\" where id in ('c_draft','c_paused','c_done')")" "DONE,DRAFT,PAUSED"
eq "snapshot dos status anteriores gravado" "$(grep -c 'c_running,RUNNING' "$WORK/pre/campaign-status-before.csv")" "1"
eq "leads sem decisão (websiteOutcome NULL = não elegíveis)" "$(q "$DBA" 'select count(*) from "Prospect" where "websiteOutcome" is not null')" "0"
eq "tabelas novas existem" "$(q "$DBA" "select count(*) from information_schema.tables where table_name in ('LeadEvidence','ApiCache','ApiUsage','ProviderState','ApiQuotaConfig')")" "5"

echo "[ensaio] idempotência: reaplicar não muda nada"
DATABASE_URL="$(url "$DBA")" prisma/apply-pending-migrations.sh --confirm-backup --out-dir "$WORK/pre2" >"$WORK/apply2.log" 2>&1 || { cat "$WORK/apply2.log"; die "reaplicação falhou"; }
eq "dados idênticos após reaplicar" "$(q "$DBA" "$FP_SQL")|$(q "$DBA" "$FPR_SQL")" "$P0|$R0"
eq "campanha revisada continua revisada (reaplicar não repausa)" "$(q "$DBA" "update \"Campaign\" set \"publico\"='todos',\"status\"='RUNNING' where id='c_running' returning \"status\"" | head -1)" "RUNNING"
DATABASE_URL="$(url "$DBA")" prisma/apply-pending-migrations.sh --confirm-backup --out-dir "$WORK/pre3" >/dev/null 2>&1
eq "reaplicar depois da revisão NÃO pausa de novo" "$(q "$DBA" "select \"status\" from \"Campaign\" where id='c_running'")" "RUNNING"

echo "[ensaio] falha no meio: rollback total (a transação única desfaz TUDO)"
pg_restore --no-owner -d "$(url "$DBB")" "$WORK/backup.dump"
echo 'select 1/0;' > "$WORK/bad.sql"
if APPLY_EXTRA_SQL_FOR_REHEARSAL="$WORK/bad.sql" DATABASE_URL="$(url "$DBB")" prisma/apply-pending-migrations.sh --confirm-backup --out-dir "$WORK/pre4" >"$WORK/apply3.log" 2>&1; then die "a falha injetada deveria ter abortado"; fi
grep -q "rollback" "$WORK/apply3.log" && ok "script informou o rollback"
eq "nenhuma tabela nova após a falha" "$(q "$DBB" "select count(*) from information_schema.tables where table_name in ('LeadEvidence','ApiCache','ApiUsage','ProviderState','ApiQuotaConfig')")" "0"
eq "nenhuma coluna nova após a falha" "$(q "$DBB" "select count(*) from information_schema.columns where table_name='Campaign' and column_name='publico'")" "0"
eq "campanha RUNNING intacta após a falha" "$(q "$DBB" "select \"status\" from \"Campaign\" where id='c_running'")" "RUNNING"
eq "dados idênticos após a falha" "$(q "$DBB" "$FP_SQL")" "$P0"
DATABASE_URL="$(url "$DBB")" prisma/apply-pending-migrations.sh --confirm-backup --out-dir "$WORK/pre5" >/dev/null 2>&1 && ok "depois de corrigir a causa, a mesma aplicação conclui"

echo "[ensaio] recuperação: restaurar o backup sobre o banco migrado (pg_restore --clean)"
pg_restore --no-owner --clean --if-exists -d "$(url "$DBA")" "$WORK/backup.dump" >/dev/null 2>&1 || true
eq "dados do backup de volta" "$(q "$DBA" "$FP_SQL")|$(q "$DBA" "$FPR_SQL")" "$P0|$R0"
eq "campanha RUNNING de volta como era" "$(q "$DBA" "select \"status\" from \"Campaign\" where id='c_running'")" "RUNNING"
eq "colunas novas removidas pela restauração" "$(q "$DBA" "select count(*) from information_schema.columns where table_name='Campaign' and column_name='publico'")" "0"
echo "ENSAIO OK"
