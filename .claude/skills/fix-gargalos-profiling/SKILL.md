---
name: fix-gargalos-profiling
description: Mede antes de otimizar: encontra o gargalo real.
---

# fix-gargalos-profiling

Categoria: Correção de testes e bugs, validação de gargalos.

## Checklist

- Definir métrica e baseline (p50/p95 de latência, memória, tempo de build).
- Backend: `--cpu-prof`/clinic.js/0x; logs de duração por rota.
- Frontend: React Profiler, Lighthouse, aba Performance e Network.
- Otimizar só o maior gargalo medido e re-medir.
- Registrar antes/depois no PR.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
