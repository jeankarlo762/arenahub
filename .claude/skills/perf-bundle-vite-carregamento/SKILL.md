---
name: perf-bundle-vite-carregamento
description: Reduz bundle e melhora carregamento (Vite).
---

# perf-bundle-vite-carregamento

Categoria: Otimização de código e qualidade.

## Checklist

- Code splitting por rota com `lazy` + `Suspense`.
- Analisar bundle (`rollup-plugin-visualizer`); trocar libs pesadas (moment → date-fns/dayjs).
- Imports nomeados para tree-shaking; evitar importar libs inteiras.
- Imagens em WebP/AVIF, `loading="lazy"`, dimensões definidas; fontes com `font-display: swap`.
- Metas: LCP < 2,5s, CLS < 0,1, INP < 200ms.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
