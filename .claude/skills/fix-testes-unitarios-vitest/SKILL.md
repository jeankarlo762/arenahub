---
name: fix-testes-unitarios-vitest
description: Escreve bons testes unitários com Vitest.
---

# fix-testes-unitarios-vitest

Categoria: Correção de testes e bugs, validação de gargalos.

## Checklist

- Padrão AAA (arrange, act, assert); um comportamento por teste.
- Testar regras de negócio e bordas: vazio, nulo, limites, datas/fuso, valores monetários.
- Nomes descrevem comportamento: "rejeita reserva em horário ocupado".
- Mocks só nas fronteiras (banco, HTTP, relógio); não mockar o que está sob teste.
- Cobertura como indicador, não meta: priorizar risco.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
