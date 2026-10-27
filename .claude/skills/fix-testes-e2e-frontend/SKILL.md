---
name: fix-testes-e2e-frontend
description: Testes de componentes e fluxos E2E do frontend.
---

# fix-testes-e2e-frontend

Categoria: Correção de testes e bugs, validação de gargalos.

## Checklist

- Testing Library: consultar por papel/label/texto como o usuário, não por classe CSS.
- Playwright para fluxos críticos: login, reservar quadra, pagar, cancelar.
- Mock de API com MSW em testes de componente.
- Cobrir estados: loading, vazio, erro, sucesso.
- Esperas por condição, nunca por tempo fixo.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
