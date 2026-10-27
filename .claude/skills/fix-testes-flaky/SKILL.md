---
name: fix-testes-flaky
description: Elimina testes instáveis (flaky).
---

# fix-testes-flaky

Categoria: Correção de testes e bugs, validação de gargalos.

## Checklist

- Rodar N vezes para confirmar (`vitest --repeat`/loop) e achar o padrão.
- Causas comuns: relógio real, ordem de testes, estado compartilhado, rede, race conditions.
- Usar fake timers e relógio injetável; isolar banco por teste/transação.
- Substituir `sleep` por espera de condição (`waitFor`, polling com timeout).
- Não aceitar retry como solução; corrigir a causa.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
