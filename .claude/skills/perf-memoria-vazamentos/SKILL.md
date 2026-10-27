---
name: perf-memoria-vazamentos
description: Acha e corrige vazamentos de memória.
---

# perf-memoria-vazamentos

Categoria: Otimização de código e qualidade.

## Checklist

- Sintomas: RSS crescente, GC frequente; usar heap snapshot.
- Causas: listeners/intervals sem cleanup, caches sem limite, closures retendo objetos.
- React: cleanup em `useEffect` (subscriptions, timers, fetch com abort).
- Caches com tamanho máximo/TTL (LRU).
- Validar com teste de carga e gráfico de memória estável.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
