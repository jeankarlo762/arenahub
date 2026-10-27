---
name: fix-concorrencia-race-conditions
description: Resolve race conditions (ex.: dupla reserva do mesmo horário).
---

# fix-concorrencia-race-conditions

Categoria: Correção de testes e bugs, validação de gargalos.

## Checklist

- Identificar "checar e depois gravar" não atômico.
- Garantir unicidade no banco (`@@unique`, constraint de exclusão) como defesa final.
- Transações com nível de isolamento adequado e retry em conflito.
- Idempotência em endpoints de pagamento/webhook (chave de idempotência).
- Teste concorrente: disparar N requisições simultâneas e verificar só 1 sucesso.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
