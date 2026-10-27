---
name: perf-cache-estrategia
description: Define cache correto e sua invalidação.
---

# perf-cache-estrategia

Categoria: Otimização de código e qualidade.

## Checklist

- Cachear leituras caras e pouco mutáveis (listas de quadras, configs) com TTL.
- Definir chave, TTL e evento de invalidação antes de implementar.
- HTTP: `Cache-Control`/`ETag` para respostas estáticas ou semi-estáticas.
- Evitar cache de dados por usuário em cache compartilhado.
- Medir hit rate; cache sem medição é palpite.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
