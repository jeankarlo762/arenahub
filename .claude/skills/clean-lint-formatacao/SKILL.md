---
name: clean-lint-formatacao
description: Configura ESLint, Prettier e hooks para padrão automático.
---

# clean-lint-formatacao

Categoria: Código limpo e padrões de qualidade.

## Checklist

- ESLint (`@typescript-eslint`, `react-hooks`) + Prettier com config única na raiz ou por pacote.
- Regras mínimas: `no-explicit-any`, `no-floating-promises`, `eqeqeq`, `no-unused-vars`.
- Pre-commit com lint-staged; CI falha em lint/format/typecheck.
- Não discutir estilo em review: o formatador decide.
- `npm run lint` e `npm run typecheck` documentados.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
