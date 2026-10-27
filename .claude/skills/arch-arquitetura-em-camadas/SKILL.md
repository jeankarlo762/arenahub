---
name: arch-arquitetura-em-camadas
description: Separa rotas, serviços, repositórios e domínio no backend.
---

# arch-arquitetura-em-camadas

Categoria: Arquitetura e engenharia sênior.

## Checklist

- Rota: HTTP e validação apenas. Serviço: regra de negócio. Repositório: acesso ao Prisma.
- Dependências apontam para dentro; domínio não conhece Fastify nem Prisma.
- Injeção de dependência simples (parâmetros/fábricas) para facilitar testes.
- DTOs de entrada/saída distintos do modelo de banco.
- Evitar "serviço-deus"; dividir por caso de uso.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
