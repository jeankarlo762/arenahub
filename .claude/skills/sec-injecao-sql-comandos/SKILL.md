---
name: sec-injecao-sql-comandos
description: Rastreia entrada não confiável até sinks perigosos: SQL, shell, path, template. Use com `$queryRaw`, `exec`, `fs`.
---

# sec-injecao-sql-comandos

Categoria: Segurança de código.

## Checklist

- Prisma: preferir API tipada; `$queryRaw` só com template tagged, nunca `$queryRawUnsafe` com concatenação.
- Nunca `child_process.exec` com input; usar `execFile` com array de args e whitelist.
- Path traversal: resolver com `path.resolve` e checar prefixo do diretório base.
- Ordenação/filtro dinâmico: mapear campos permitidos (whitelist), não repassar string do cliente.
- Sem `eval`, `new Function`, `vm` com dados externos.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
