---
name: clean-react-componentes
description: Padrões de componentes React limpos. Use ao criar ou refatorar UI.
---

# clean-react-componentes

Categoria: Código limpo e padrões de qualidade.

## Checklist

- Componentes pequenos e focados; lógica em hooks customizados (`useReservas`).
- Props tipadas; evitar prop drilling profundo (context ou composição).
- Estado mínimo e derivado quando possível; `useEffect` só para sincronização externa.
- Keys estáveis em listas (nunca índice em listas mutáveis).
- Separar apresentação de acesso a dados; classes Tailwind repetidas viram componente/variante.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
