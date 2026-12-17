# Laboratório Docker — UniSENAI (Computação em Nuvem)

Aplicação HTTP em Node.js (`server.js`) + Redis, orquestrados com Docker Compose.
Não contém senhas, tokens ou credenciais.

## Estrutura
```
laboratorio-docker/
├── server.js        # app Node.js (porta 3000; rotas / e /health)
├── Dockerfile       # node:22-alpine, usuário não-root, porta 3000, CMD
├── .dockerignore    # .git, *.log, .env
├── compose.yaml     # app + redis, rede dedicada, volume redisdata, hardening
├── evidencias/      # saídas dos comandos dos exercícios 01 a 10
└── respostas/exercicios-escritos.md   # exercícios 11 a 20
```

## Construir
```bash
docker build -t unisenai-app:1.0 .
```

## Iniciar
```bash
docker compose up -d --build
docker compose ps
```
A porta do host é `8080` por padrão; se estiver ocupada: `APP_PORT=8082 docker compose up -d`.

## Testar
```bash
curl -i http://localhost:8080/
curl -i http://localhost:8080/health
docker compose exec redis redis-cli SET aluno "Seu Nome"
docker compose exec redis redis-cli GET aluno
```

## Encerrar
```bash
docker compose down        # para e remove containers e rede, mantém o volume redisdata
docker compose down -v     # também apaga o volume (dados do Redis perdidos)
```

## Dificuldades registradas
- **Conflito de porta 8080 (exercício 10):** `docker compose up` falhou com
  `Bind for 0.0.0.0:8080 failed: port is already allocated`. Hipótese: outro container
  já publicava a 8080 (`docker ps --filter publish=8080`). Correção: parametrizar a
  porta do host com `APP_PORT` e subir em `8082`. Detalhes em `evidencias/10-troubleshooting.txt`.
- **Docker daemon:** no ambiente em nuvem usado para executar o laboratório o daemon não
  estava ativo; foi iniciado manualmente com `dockerd`.
- **Observação:** o `compose.yaml` usa a imagem `unisenai-app:1.0` construída localmente
  (`build: .`); `REDIS_HOST=redis` é apenas variável de ambiente, conforme o enunciado
  (a app não conecta no Redis por código).
