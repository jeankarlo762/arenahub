---
name: clean-nomes-intencao
description: Nomeia variáveis, funções e arquivos pela intenção. Use ao escrever ou revisar código novo.
---

# clean-nomes-intencao

Categoria: Código limpo e padrões de qualidade.

## Checklist

- Nomes revelam intenção: `reservasDoDia`, não `data2`; booleanos como `ehAtivo`/`temConflito`.
- Funções são verbos, tipos/componentes são substantivos.
- Sem abreviações obscuras nem prefixos húngaros.
- Manter o idioma do domínio consistente (pt-BR do negócio, termos técnicos em inglês) conforme o código existente.
- Renomear é barato: ajuste nome enganoso assim que notar.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
