# Backups (Railway)

Serviço cron que roda `pg_dump` dos bancos do arenahub e do CRM e guarda no bucket do projeto `backups`.
Retenção: 7 dias completos + 4 semanas (dumps de domingo).

Variáveis do serviço: `TARGETS`, `ARENAHUB_DATABASE_URL`, `CRM_DATABASE_URL`, `BUCKET`, `ENDPOINT`,
`REGION`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY` (as do bucket vêm por referência `${{backups-bucket.*}}`).

Restaurar: `restore.sh arenahub "<url do banco de teste>" [arquivo.dump]`.
