# Respostas — Exercícios escritos (11 a 20)

## Exercício 11 — Containers x máquinas virtuais
Uma VM virtualiza o hardware e roda um sistema operacional completo (kernel próprio) sobre um hypervisor; o container virtualiza apenas o nível de processo e **compartilha o kernel do host**, isolado por namespaces e cgroups. Por isso a VM pesa GBs e leva minutos para subir, enquanto o container pesa MBs e sobe em segundos. Vantagem operacional: em escalonamento ou CI/CD dá para subir dezenas de réplicas em segundos, com muito menos consumo de CPU/RAM.

## Exercício 12 — Imagens x containers
A imagem é um molde imutável (camadas somente leitura); o container é uma instância em execução dessa imagem, com uma camada gravável fina por cima. Cinco containers a partir da mesma imagem (`docker run` cinco vezes, ou `--scale app=5` no Compose) compartilham as camadas da imagem no disco e têm cada um seu próprio sistema de arquivos gravável, processos, rede e ID. É a relação classe → objetos.

## Exercício 13 — Dockerfile e camadas
`FROM` define a imagem base; `COPY` traz arquivos do contexto de build para a imagem; `RUN` executa comandos durante o build (instalar pacotes, compilar); `USER` define o usuário com que o processo roda; `CMD` define o comando padrão ao iniciar o container. Cada instrução gera uma camada em cache: ao mudar uma instrução, ela e **todas as seguintes** são refeitas. Por isso se copia primeiro o que muda pouco (`package.json`/`pom.xml` + instalação de dependências) e só depois o código-fonte.

## Exercício 14 — Portas e DNS
Publica-se com `-p 8080:3000` (host:container) ou, no Compose, `ports: ["8080:3000"]`. Em uma rede definida pelo usuário (bridge criada pelo Compose, por exemplo), o Docker tem um DNS embutido (127.0.0.11) que resolve o **nome do serviço/container** para o IP interno; assim a `app` acessa o banco por `redis:6379`, sem IPs fixos. Na rede bridge padrão (`docker0`) esse DNS por nome não existe.

## Exercício 15 — Persistência
O sistema de arquivos do container some quando ele é removido; para preservar os dados do banco, monta-se um **volume nomeado** no diretório de dados (`redisdata:/data`) e recria-se o container sem `down -v`. Diferenças: *volume nomeado* é gerenciado pelo Docker (`/var/lib/docker/volumes`), portável e indicado para bancos; *bind mount* mapeia uma pasta específica do host (bom para desenvolvimento, depende do caminho e das permissões do host); *tmpfs* fica só na memória RAM e some quando o container para (bom para dados temporários ou sensíveis).

## Exercício 16 — Docker Compose
O Compose descreve frontend, backend e banco em um único arquivo e sobe/derruba tudo com um comando, criando a rede, os volumes e a ordem de inicialização. Configurações do `compose.yaml`: `build`/`image` (origem da imagem), `ports` (publicação), `environment`/`env_file` (variáveis), `depends_on` com `healthcheck` (ordem e prontidão), `volumes` (persistência), `networks` (isolamento) e `restart` (política de reinício).

## Exercício 17 — Segurança
| Risco | Consequência | Correção |
|---|---|---|
| Rodar como **root** | Uma falha na aplicação dá privilégios altos dentro do container e facilita escapar para o host | `USER node`/usuário sem privilégios, `cap_drop: ALL`, `no-new-privileges` |
| **Credenciais no Dockerfile** | Ficam gravadas nas camadas e no histórico da imagem (`docker history`), vazando para quem puxar a imagem | Passar segredos por variáveis em runtime (`.env` fora do git), Docker/Compose secrets ou cofre; usar `.dockerignore` |
| Container **privileged** | Acesso quase total aos dispositivos e ao kernel do host; escape trivial | Nunca usar `privileged`; conceder só a capability necessária (`cap_add`) e manter o filesystem `read_only` |

## Exercício 18 — Scan e SBOM
Docker Scout e Trivy analisam as camadas da imagem e comparam pacotes e bibliotecas com bases de CVEs, apontando vulnerabilidades por severidade e a versão corrigida; devem rodar no pipeline antes do push. **SBOM** (Software Bill of Materials) é o inventário de todos os componentes e versões dentro da imagem. Com ele, quando surge uma CVE nova, é possível saber rapidamente se e onde a dependência afetada está em uso, sem reanalisar tudo, e priorizar a atualização.

## Exercício 19 — CI/CD
Ordem: **1) lint do Dockerfile** (hadolint) → **2) build** → **3) testes** → **4) scan** de vulnerabilidades → **5) push** para o registry → **6) deploy**. Promove-se a *mesma imagem* (mesmo digest) de homologação para produção porque o que foi testado e escaneado é exatamente o que vai rodar; reconstruir para cada ambiente poderia gerar um artefato diferente (dependências novas, base atualizada) e quebrar a garantia de que "funcionou em homologação". Só a configuração (variáveis) muda entre ambientes.

## Exercício 20 — Diagnóstico
**Container que encerra logo:** é sinal de que o processo principal terminou ou falhou. Ver o código de saída e os logs (`docker ps -a`, `docker logs`, `docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}}'`); causas comuns: erro na aplicação, variável ausente, `CMD` errado, falta de memória (OOM, código 137). **Container ativo mas sem responder HTTP:** conferir a porta publicada (`docker port`/`docker ps`), se o app escuta em `0.0.0.0` e não só em `127.0.0.1`, o healthcheck, o firewall e a rede; testar de dentro (`docker exec`) e do host (`curl`). Comandos úteis: `docker ps -a`, `docker logs -f <c>`, `docker inspect <c>`, `docker exec -it <c> sh`, `docker stats`, `docker events`.
