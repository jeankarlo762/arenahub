// Servidor de produção — SPA estático com fallback pra /index.html em
// qualquer rota (necessário pro roteador client-side de 2 páginas:
// / e /sobre não existem como arquivo físico).
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import handler from 'serve-handler'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST_DIR = path.join(__dirname, 'dist')
const PORT = process.env.PORT || 3000

const server = http.createServer((req, res) => {
  handler(req, res, {
    public: DIST_DIR,
    rewrites: [{ source: '**', destination: '/index.html' }],
  })
})

server.listen(PORT, () => {
  console.log(`grupomk server ouvindo na porta ${PORT}`)
})
