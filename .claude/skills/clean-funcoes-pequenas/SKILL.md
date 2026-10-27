---
name: clean-funcoes-pequenas
description: Mantém funções curtas, com uma responsabilidade e poucos parâmetros.
---

# clean-funcoes-pequenas

Categoria: Código limpo e padrões de qualidade.

## Checklist

- Uma função faz uma coisa; se precisa de "e" para descrevê-la, divida.
- Máx. ~30 linhas e 3 parâmetros; mais que isso vira objeto de opções tipado.
- Early return em vez de `if` aninhado (>2 níveis).
- Sem flags booleanas que mudam comportamento; crie duas funções.
- Separar cálculo puro de efeito colateral (I/O).

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
