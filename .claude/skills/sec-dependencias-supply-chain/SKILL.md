---
name: sec-dependencias-supply-chain
description: Audita dependências e pipeline de CI. Use ao adicionar pacote ou revisar lockfile.
---

# sec-dependencias-supply-chain

Categoria: Segurança de código.

## Checklist

- `npm audit --omit=dev` em backend e frontend; tratar high/critical.
- Lockfile commitado e `npm ci` no CI; versões fixas para libs críticas.
- Revisar pacote novo: mantenedor, downloads, scripts `postinstall`, typosquatting.
- Remover dependências não usadas (`depcheck`).
- GitHub Actions: pinar actions por SHA, `permissions` mínimas, sem `pull_request_target` com checkout de PR.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
