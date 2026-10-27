---
name: arch-frontend-arquitetura-estado
description: Organiza o frontend: rotas, dados remotos e estado.
---

# arch-frontend-arquitetura-estado

Categoria: Arquitetura e engenharia sênior.

## Checklist

- Dados do servidor com React Query/SWR (cache, revalidação); estado de UI local.
- Camada `api/` tipada, única, com tratamento de erro e auth centralizados.
- Estrutura por feature; componentes de UI base reutilizáveis (design system Tailwind).
- Rotas protegidas por papel; formulários com react-hook-form + schema compartilhado.
- Acessibilidade e responsividade como requisito, não extra.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
