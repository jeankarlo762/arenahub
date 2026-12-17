#!/bin/sh
# Repovoa a "Arena Demonstração" (seed-demo + divisão em unidades) na subida do serviço.
# Só roda com DEMO_RESEED=1 e nunca em produção. Roda em segundo plano para não atrasar
# o healthcheck; enquanto a variável estiver ligada, cada reinício repovoa a demo de novo,
# então desligue a variável depois de usar.
[ "$DEMO_RESEED" = "1" ] || exit 0
if [ "$RAILWAY_ENVIRONMENT_NAME" = "production" ] || [ "$NODE_ENV" = "production" -a -z "$RAILWAY_ENVIRONMENT_NAME" ]; then
  echo "[demo-reseed] ignorado: não roda em produção"
  exit 0
fi
(
  echo "[demo-reseed] repovoando a Arena Demonstração..."
  if npx tsx prisma/seed-demo.ts && node dist/scripts/demo-units.js; then
    echo "[demo-reseed] concluído"
  else
    echo "[demo-reseed] falhou"
  fi
) &
exit 0
