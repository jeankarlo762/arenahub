---
name: perf-frontend-react-render
description: Reduz renderizações e trabalho no React.
---

# perf-frontend-react-render

Categoria: Otimização de código e qualidade.

## Checklist

- Medir com React Profiler antes de memoizar.
- `memo`/`useMemo`/`useCallback` somente onde há ganho comprovado.
- Estado local o mais baixo possível; dividir contexts para evitar rerender amplo.
- Virtualizar listas longas (agenda, tabelas grandes).
- Debounce em busca e filtros; evitar cálculos pesados no render.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
