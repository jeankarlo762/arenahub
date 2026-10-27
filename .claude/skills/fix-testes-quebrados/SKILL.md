---
name: fix-testes-quebrados
description: Diagnostica e conserta testes que falham, sem mascarar.
---

# fix-testes-quebrados

Categoria: Correção de testes e bugs, validação de gargalos.

## Checklist

- Decidir primeiro: o teste está errado ou o código está errado?
- Ler a mensagem de falha completa e o diff esperado/obtido.
- Nunca pular (`skip`), apagar ou afrouxar asserção só para ficar verde.
- Atualizar snapshots somente após conferir que a mudança é intencional.
- Rodar o teste isolado (`vitest run arquivo -t nome`) e depois a suíte toda.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
