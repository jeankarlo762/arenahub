---
name: clean-estrutura-pastas-modulos
description: Organiza pastas e módulos por domínio, com dependências em uma direção.
---

# clean-estrutura-pastas-modulos

Categoria: Código limpo e padrões de qualidade.

## Checklist

- Agrupar por feature/domínio (reservas, torneios, financeiro), não por tipo técnico apenas.
- Sem imports circulares; camadas só dependem para dentro.
- Arquivos pequenos e coesos; `index.ts` só para API pública do módulo.
- Nomes de arquivo consistentes (kebab-case ou o padrão vigente).
- Separar código compartilhado em `shared/` com critério claro.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
