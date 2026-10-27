---
name: clean-comentarios-docs
description: Comenta o porquê, não o quê. Mantém documentação enxuta e atual.
---

# clean-comentarios-docs

Categoria: Código limpo e padrões de qualidade.

## Checklist

- Código autoexplicativo; comentário só para decisão não óbvia, workaround ou regra de negócio.
- Remover código comentado e TODOs sem dono/ticket.
- JSDoc em APIs públicas e funções com contrato sutil.
- README com setup que realmente funciona; atualizar junto com a mudança.
- ADRs curtos para decisões relevantes em `docs/`.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
