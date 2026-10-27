---
name: perf-qualidade-continua-metricas
description: Mede qualidade de forma contínua e evita regressão.
---

# perf-qualidade-continua-metricas

Categoria: Otimização de código e qualidade.

## Checklist

- Cobertura, complexidade ciclomática e duplicação acompanhadas no CI (sem virar meta cega).
- Limites de bundle e de tempo de teste como "performance budget".
- Dependências desatualizadas revisadas periodicamente (Renovate/Dependabot).
- Dívida técnica registrada e priorizada, não escondida.
- Revisão de código com checklist objetivo.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
