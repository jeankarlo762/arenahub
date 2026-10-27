---
name: perf-observabilidade-logs-metricas
description: Adiciona logs estruturados, métricas e tracing úteis.
---

# perf-observabilidade-logs-metricas

Categoria: Otimização de código e qualidade.

## Checklist

- Logs JSON estruturados (pino do Fastify) com `requestId`; níveis corretos.
- Métricas: latência por rota, taxa de erro, throughput, uso de pool de banco.
- Alertas em sintomas de usuário (erro 5xx, p95), não só em CPU.
- Healthcheck `/health` (liveness) e `/ready` (dependências).
- Sem PII nos logs.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
