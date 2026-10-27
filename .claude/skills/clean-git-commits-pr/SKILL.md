---
name: clean-git-commits-pr
description: Boas práticas de commits, branches e PRs.
---

# clean-git-commits-pr

Categoria: Código limpo e padrões de qualidade.

## Checklist

- Commits pequenos e atômicos, mensagem no imperativo explicando o porquê.
- Conventional Commits (`feat:`, `fix:`, `refactor:`, `chore:`).
- PR focado em uma mudança, com descrição, como testar e screenshots de UI.
- Não misturar refactor com mudança de comportamento no mesmo commit.
- Nunca commitar segredos, builds ou `node_modules`.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
