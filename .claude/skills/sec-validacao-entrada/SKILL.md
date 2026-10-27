---
name: sec-validacao-entrada
description: Valida toda entrada externa com schema (Zod/JSON Schema do Fastify). Use ao criar ou alterar rotas.
---

# sec-validacao-entrada

Categoria: Segurança de código.

## Checklist

- Schema de `body`, `params`, `querystring` e `headers` em toda rota Fastify.
- Limites: tamanho de string, arrays, paginação (`take` máximo), números e datas.
- Rejeitar campos desconhecidos (`additionalProperties: false` / `.strict()`).
- Normalizar e-mail, telefone, CPF/CNPJ antes de persistir; validar dígitos verificadores.
- Validar também o que vem de webhooks e integrações.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
