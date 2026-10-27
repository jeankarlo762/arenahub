---
name: fix-testes-integracao-api
description: Testes de integração das rotas Fastify com banco real de teste.
---

# fix-testes-integracao-api

Categoria: Correção de testes e bugs, validação de gargalos.

## Checklist

- `app.inject()` do Fastify para chamar rotas sem subir porta.
- Banco de teste isolado (SQLite/Postgres efêmero), migrations aplicadas, limpeza entre testes.
- Cobrir: sucesso, validação 400, 401/403, 404, conflito 409.
- Factories/fixtures em vez de dados espalhados.
- Testar contratos de resposta (formato, campos, status).

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
