---
name: arch-refatoracao-divida-tecnica
description: Refatora com segurança e gerencia dívida técnica.
---

# arch-refatoracao-divida-tecnica

Categoria: Arquitetura e engenharia sênior.

## Checklist

- Testes de caracterização antes de mexer em código sem cobertura.
- Passos pequenos, sempre verdes; refactor separado de feature.
- Padrões: strangler, branch by abstraction, expand/contract.
- Inventário de dívida com impacto × esforço; atacar o que trava o time.
- Regra do escoteiro: deixe melhor do que encontrou, dentro do escopo.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
