---
name: clean-tratamento-erros
description: Padroniza erros: tipados, com contexto, sem engolir exceções.
---

# clean-tratamento-erros

Categoria: Código limpo e padrões de qualidade.

## Checklist

- Classes de erro de domínio (`NotFoundError`, `ConflictError`) mapeadas para HTTP em um único error handler do Fastify.
- Nunca `catch {}` vazio; logar com contexto ou propagar.
- Não vazar stack trace ou mensagem interna ao cliente.
- Falhas esperadas viram retorno/erro tipado; inesperadas sobem.
- Frontend: estados de erro e loading explícitos em toda chamada.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
