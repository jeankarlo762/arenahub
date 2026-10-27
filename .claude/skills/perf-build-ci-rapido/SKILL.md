---
name: perf-build-ci-rapido
description: Acelera build, testes e pipeline de CI.
---

# perf-build-ci-rapido

Categoria: Otimização de código e qualidade.

## Checklist

- Cache de `node_modules`/npm no GitHub Actions; `npm ci`.
- Rodar lint, typecheck e testes em paralelo; só o que mudou quando possível.
- Vitest com `--changed`/sharding em suítes grandes.
- Docker/Nixpacks: camadas ordenadas para aproveitar cache.
- Medir tempo de cada job e atacar o mais lento.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
