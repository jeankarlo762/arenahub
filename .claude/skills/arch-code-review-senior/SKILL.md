---
name: arch-code-review-senior
description: Faz code review de nível sênior: correção, risco e manutenibilidade.
---

# arch-code-review-senior

Categoria: Arquitetura e engenharia sênior.

## Checklist

- Ordem: correção → segurança → design → desempenho → legibilidade → estilo.
- Comentar com motivo e sugestão; distinguir bloqueante de opcional.
- Checar casos de borda, tratamento de erro, testes e migração de dados.
- Avaliar impacto operacional: logs, métricas, rollback, compatibilidade.
- Elogiar o que está bom; revisar o PR, não a pessoa.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
