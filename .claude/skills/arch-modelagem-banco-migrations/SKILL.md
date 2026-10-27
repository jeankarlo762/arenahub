---
name: arch-modelagem-banco-migrations
description: Modela o schema e conduz migrations com segurança.
---

# arch-modelagem-banco-migrations

Categoria: Arquitetura e engenharia sênior.

## Checklist

- Normalizar até onde faz sentido; constraints (`unique`, FK, `check`) refletindo regras.
- Valores monetários em centavos inteiros/Decimal, nunca float.
- Datas em UTC; fuso da arena tratado na borda.
- Migrations pequenas, reversíveis e compatíveis com deploy sem downtime (expand → migrate → contract).
- Soft delete só quando há requisito; auditoria com `createdAt/updatedAt`.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
