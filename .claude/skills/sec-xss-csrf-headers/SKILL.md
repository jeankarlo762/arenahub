---
name: sec-xss-csrf-headers
description: Protege o frontend e a API contra XSS, CSRF e falta de headers de segurança. Use ao renderizar HTML ou configurar CORS.
---

# sec-xss-csrf-headers

Categoria: Segurança de código.

## Checklist

- React: nunca `dangerouslySetInnerHTML` sem sanitizar (DOMPurify); validar URLs `href` (bloquear `javascript:`).
- `@fastify/helmet` ativo; CSP restritiva no frontend (`server.mjs`/`vercel.json`).
- CORS com origens explícitas, nunca `*` com credenciais.
- CSRF: cookies `sameSite` + token ou header customizado em mutações com cookie.
- `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors` configurados.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
