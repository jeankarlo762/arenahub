---
name: clean-typescript-rigoroso
description: Aplica TypeScript estrito. Use ao tipar ou ao ver `any`.
---

# clean-typescript-rigoroso

Categoria: Código limpo e padrões de qualidade.

## Checklist

- `strict: true`; proibir `any` implícito; preferir `unknown` + narrowing.
- Tipos de domínio explícitos (`ReservaId`, status como union literal), não `string` solta.
- Derivar tipos de schemas (Zod `z.infer`) e do Prisma, sem duplicar.
- Evitar `as` e `!`; se necessário, comentar o porquê.
- Retorno de funções públicas tipado explicitamente.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
