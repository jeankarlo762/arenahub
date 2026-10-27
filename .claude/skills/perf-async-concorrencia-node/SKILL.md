---
name: perf-async-concorrencia-node
description: Usa async/await corretamente e evita bloquear o Node.
---

# perf-async-concorrencia-node

Categoria: Otimização de código e qualidade.

## Checklist

- `Promise.all` para operações independentes; sequencial só quando há dependência.
- Limitar concorrência em lotes grandes (p-limit).
- Nunca `await` dentro de loop sem necessidade; sem promises soltas (`no-floating-promises`).
- Streams para arquivos/exports grandes em vez de carregar tudo em memória.
- Timeouts e cancelamento (`AbortController`) em chamadas externas.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
