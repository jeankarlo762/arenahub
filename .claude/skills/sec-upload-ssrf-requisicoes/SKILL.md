---
name: sec-upload-ssrf-requisicoes
description: Segura uploads de arquivo e requisições HTTP de saída com URL vinda do usuário.
---

# sec-upload-ssrf-requisicoes

Categoria: Segurança de código.

## Checklist

- Upload: validar MIME real (magic bytes), extensão, tamanho máximo; renomear com UUID; armazenar fora do webroot/em bucket.
- Nunca servir upload com tipo executável/HTML inline; `Content-Disposition` adequado.
- SSRF: bloquear IPs privados/loopback/metadata (169.254.169.254) em fetch com URL externa; allowlist de hosts.
- Timeout e limite de tamanho em toda chamada HTTP de saída.
- Imagens: reprocessar para remover metadados/payloads.

## Como aplicar

1. Leia o código afetado em `backend/src` e/ou `frontend/src` antes de opinar.
2. Aplique o checklist e liste achados com `arquivo:linha`.
3. Proponha a menor mudança que resolve; valide com `npm test` / `npm run build`.
