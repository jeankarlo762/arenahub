# Aplicação HTTP Node.js do laboratório UniSENAI.
FROM node:22-alpine
WORKDIR /app

COPY server.js .

# A imagem node já traz o usuário não-root "node" (uid 1000).
USER node

EXPOSE 3000
CMD ["node", "server.js"]
