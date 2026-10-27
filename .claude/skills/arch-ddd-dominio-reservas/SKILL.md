---
name: arch-ddd-dominio-reservas
description: Modela o domínio (quadras, reservas, torneios, financeiro) com linguagem ubíqua.
---

# arch-ddd-dominio-reservas

Categoria: Arquitetura e engenharia sênior.

## Checklist

- Definir contextos delimitados: Agenda, Torneios, Financeiro, Clientes.
- Regras de negócio (conflito de horário, cancelamento, preço) em entidades/serviços de domínio, testáveis sem I/O.
- Value objects para dinheiro, período e documento.
- Eventos de domínio (`ReservaConfirmada`) para desacoplar efeitos (e-mail, financeiro).
- Glossário do negócio em `docs/`.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
