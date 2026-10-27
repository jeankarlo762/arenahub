---
name: sec-autenticacao-jwt
description: Revisa login, sessões, JWT e recuperação de senha. Use ao mexer em auth, tokens ou cookies.
---

# sec-autenticacao-jwt

Categoria: Segurança de código.

## Checklist

- Hash de senha com bcrypt/argon2 (custo adequado); nunca MD5/SHA simples.
- JWT: algoritmo fixo, `exp` curto, secret forte vindo de env, refresh token rotativo e revogável.
- Rate limit e bloqueio progressivo em login e recuperação de senha (`@fastify/rate-limit`).
- Mensagens de erro iguais para usuário inexistente e senha errada (sem enumeração).
- Cookies `httpOnly`, `secure`, `sameSite`; nunca guardar token em localStorage se evitável.
- Invalidar sessões ao trocar senha.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
