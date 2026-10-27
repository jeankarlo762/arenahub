---
name: perf-banco-prisma
description: Otimiza uso do banco com Prisma.
---

# perf-banco-prisma

Categoria: Otimização de código e qualidade.

## Checklist

- Índices para colunas de filtro/ordenação/FK; revisar `@@index` e `@@unique`.
- `select` em vez de buscar linhas inteiras; paginação por cursor em listas grandes.
- Agregações no banco (`groupBy`, `aggregate`), não em JS.
- Reuso de uma única instância do `PrismaClient`; pool de conexões dimensionado.
- Transações curtas; nada de I/O externo dentro delas.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
