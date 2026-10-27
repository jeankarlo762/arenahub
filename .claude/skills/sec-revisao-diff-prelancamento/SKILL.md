---
name: sec-revisao-diff-prelancamento
description: Revisão de segurança de um diff/PR e gate pré-deploy. Use antes de merge ou release.
---

# sec-revisao-diff-prelancamento

Categoria: Segurança de código.

## Checklist

- Listar o que mudou em superfície: rotas novas, queries, auth, upload, env vars.
- Para cada achado exigir caminho fonte→sink com `arquivo:linha`; descartar suspeitas sem prova.
- Classificar severidade (crítico/alto/médio/baixo) e sugerir patch mínimo.
- Checklist pré-launch: debug off, stack trace oculto, CORS, rate limit, headers, logs sem PII, backups.
- Bloqueantes vs. ajustes para a próxima semana, em listas separadas.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
