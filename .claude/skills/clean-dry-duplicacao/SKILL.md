---
name: clean-dry-duplicacao
description: Remove duplicação de forma pragmática. Use quando o mesmo trecho aparece 3 vezes.
---

# clean-dry-duplicacao

Categoria: Código limpo e padrões de qualidade.

## Checklist

- Regra dos três: duplique 2×, abstraia na 3ª.
- Abstrair conhecimento (regra de negócio), não só texto parecido.
- Preferir composição e funções utilitárias a herança.
- Duplicação errada é pior que abstração prematura; não force.
- Centralizar constantes e regras (preços, horários, status) num só lugar.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
