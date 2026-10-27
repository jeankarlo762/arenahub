---
name: fix-causa-raiz-debug
description: Debug sistemático até a causa raiz, não o sintoma.
---

# fix-causa-raiz-debug

Categoria: Correção de testes e bugs, validação de gargalos.

## Checklist

- Formular hipótese, prever o que veria, testar; evitar mudanças aleatórias.
- Bisect: `git bisect` para achar o commit que quebrou.
- Perguntar "por quê?" 5 vezes até chegar na origem real.
- Logs e breakpoints direcionados; remover depois.
- Documentar a causa no commit/PR para evitar recorrência.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
