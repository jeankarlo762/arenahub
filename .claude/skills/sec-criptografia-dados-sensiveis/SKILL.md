---
name: sec-criptografia-dados-sensiveis
description: Revisa criptografia, aleatoriedade e proteção de dados pessoais (LGPD). Use com CPF, pagamento, tokens.
---

# sec-criptografia-dados-sensiveis

Categoria: Segurança de código.

## Checklist

- Aleatoriedade segura: `crypto.randomBytes`/`randomUUID`, nunca `Math.random` para token.
- Comparações de segredo em tempo constante (`timingSafeEqual`).
- TLS obrigatório; HSTS; sem fallback para HTTP.
- Minimizar dado pessoal armazenado; mascarar em logs e respostas (CPF, cartão, telefone).
- Dados de pagamento: nunca armazenar PAN/CVV; usar tokens do gateway.
- Webhooks de pagamento: validar assinatura HMAC e idempotência.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
