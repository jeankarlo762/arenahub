---
name: sec-segredos-env
description: Encontra e previne vazamento de credenciais em código, histórico git, logs e CI. Use antes de commitar config.
---

# sec-segredos-env

Categoria: Segurança de código.

## Checklist

- Nenhum segredo em código, `.env` commitado, `railway.json` ou workflows; usar variáveis do Railway/GitHub Secrets.
- `.env.example` só com placeholders; `.gitignore` cobrindo `.env*`.
- Se um segredo vazou: **rotacionar**, não apenas apagar do código.
- Nunca logar tokens, senhas, CPF completo ou payload de pagamento.
- Frontend: só `VITE_*` públicos; nada sensível no bundle.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
