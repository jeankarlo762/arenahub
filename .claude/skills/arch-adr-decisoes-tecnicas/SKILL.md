---
name: arch-adr-decisoes-tecnicas
description: Registra decisões de arquitetura (ADR) e avalia trade-offs.
---

# arch-adr-decisoes-tecnicas

Categoria: Arquitetura e engenharia sênior.

## Checklist

- ADR: contexto, opções, decisão, consequências, status.
- Comparar ao menos 2 alternativas com critérios explícitos (custo, risco, prazo, time).
- Preferir tecnologia chata e conhecida; justificar exceções.
- Guardar em `docs/adr/NNNN-titulo.md`.
- Revisitar ADRs quando o contexto mudar.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
