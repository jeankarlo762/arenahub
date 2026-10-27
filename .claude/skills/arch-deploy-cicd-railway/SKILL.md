---
name: arch-deploy-cicd-railway
description: Pipeline de deploy confiável no Railway/Vercel.
---

# arch-deploy-cicd-railway

Categoria: Arquitetura e engenharia sênior.

## Checklist

- CI obrigatório: lint, typecheck, testes, build antes do merge.
- Ambientes separados (dev/staging/prod) com variáveis próprias.
- Migrations rodando de forma controlada no deploy; rollback planejado.
- Healthcheck configurado no `railway.json`; deploys sem downtime.
- Checklist pré-deploy e plano de reversão documentados.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
