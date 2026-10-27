---
name: perf-api-fastify
description: Otimiza a camada HTTP do Fastify.
---

# perf-api-fastify

Categoria: Otimização de código e qualidade.

## Checklist

- Schemas de resposta (serialização rápida via `fast-json-stringify`).
- Compressão (`@fastify/compress`), keep-alive e timeouts coerentes.
- Paginação e filtros server-side; limitar payloads.
- Tarefas pesadas (e-mail, relatórios) para fila/background, não na requisição.
- Evitar trabalho síncrono bloqueante no event loop.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
