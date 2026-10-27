---
name: sec-autorizacao-multitenant
description: Caça IDOR, falta de checagem de papel e vazamento entre arenas/tenants. Use em toda rota que recebe um ID.
---

# sec-autorizacao-multitenant

Categoria: Segurança de código.

## Checklist

- Toda query filtra por `arenaId`/tenant do usuário autenticado, nunca só pelo ID da URL.
- Checar papel (admin, gestor, cliente) em hook/preHandler centralizado, não ad hoc.
- Evitar mass assignment: whitelist de campos no body (schema), nunca `data: request.body` no Prisma.
- Testar: usuário A tentando ler/editar recurso do usuário B deve dar 403/404.
- Rotas de listagem nunca retornam registros de outro tenant.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
