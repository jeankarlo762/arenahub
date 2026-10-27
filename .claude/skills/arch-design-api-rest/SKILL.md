---
name: arch-design-api-rest
description: Desenha APIs REST consistentes e evolutivas.
---

# arch-design-api-rest

Categoria: Arquitetura e engenharia sênior.

## Checklist

- Recursos no plural, verbos HTTP corretos, status codes precisos.
- Formato único de erro `{code, message, details}`; paginação e filtros padronizados.
- Versionamento (`/v1`) e mudanças retrocompatíveis.
- Idempotência em PUT/DELETE e chaves de idempotência em POST sensíveis.
- OpenAPI gerado do schema Fastify como contrato com o frontend.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
