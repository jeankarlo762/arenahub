---
name: fix-reproduzir-bug
description: Reproduz o bug antes de corrigir. Use em qualquer relato de defeito.
---

# fix-reproduzir-bug

Categoria: Correção de testes e bugs, validação de gargalos.

## Checklist

- Coletar passos, ambiente, versão, logs e resultado esperado vs. obtido.
- Escrever um teste que falha (ou script mínimo) que prova o bug.
- Reduzir ao menor caso possível removendo variáveis.
- Só então corrigir; o teste passa a ser a prova de regressão.
- Se não reproduz: checar dados, timezone, concorrência e diferenças de ambiente.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
