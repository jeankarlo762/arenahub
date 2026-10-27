---
name: arch-escalabilidade-resiliencia
description: Prepara o sistema para crescer e falhar com elegância.
---

# arch-escalabilidade-resiliencia

Categoria: Arquitetura e engenharia sênior.

## Checklist

- Backend stateless para escalar horizontalmente (Railway).
- Timeouts, retries com backoff e circuit breaker em integrações.
- Filas para trabalho assíncrono e picos; processamento idempotente.
- Degradação graciosa: falha de e-mail/pagamento não derruba a reserva.
- Teste de carga antes de eventos grandes (torneios).

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
