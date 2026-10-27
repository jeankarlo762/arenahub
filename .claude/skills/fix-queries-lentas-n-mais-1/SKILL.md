---
name: fix-queries-lentas-n-mais-1
description: Detecta e corrige queries lentas e N+1 no Prisma.
---

# fix-queries-lentas-n-mais-1

Categoria: Correção de testes e bugs, validação de gargalos.

## Checklist

- Ativar log de queries (`log: ['query']`) e contar queries por requisição.
- N+1: trocar loops com `findUnique` por `include`/`select` ou `findMany` com `in`.
- `EXPLAIN` nas queries lentas; criar índices para filtros e ordenações frequentes (`@@index`).
- Selecionar só colunas necessárias; paginar sempre.
- Operações em lote com `createMany`/transações em vez de loops.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
