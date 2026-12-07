import './shared/config/timezone'
import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import { env } from './shared/config/env'
import { registerRoutes } from './routes'
import { errorHandler } from './shared/http/error-handler'
import { initObservability } from './shared/config/observability'
import { randomUUID } from 'node:crypto'
import { prisma } from './shared/config/database'
import { tenantStore, createStore, getTenantId } from './shared/config/tenant-context'
import { startReminderScheduler } from './services/reminder.service'
import { startRotatingOrdersScheduler } from './services/rotating.service'
import { startBookingOrdersScheduler } from './services/booking-order.service'
import { startTenantExpiryScheduler } from './services/tenant-expiry.service'
import { startRentalBookingScheduler } from './services/rental-booking.service'
import { startCrmSupportSync, stopCrmSupportSync } from './services/crm-support-sync.service'
import { startSiteLeadRetry, stopSiteLeadRetry } from './services/crm-lead-forward.service'

// bodyLimit raised to 8MB so base64 image payloads (player/team photos) fit.
// trustProxy: confia só no primeiro proxy (a borda do Railway) para obter o IP real do
// cliente. O Fastify 5 não aceita mais o número `1`; a função abaixo faz o mesmo. É seguro
// porque a API só é alcançável pela borda do Railway. Se um dia a API ficar exposta direto,
// defina TRUST_PROXY com o IP/CIDR do proxy. Não usar `true`: confiaria em X-Forwarded-For
// forjado pelo cliente e permitiria burlar o rate limit por IP.
initObservability()

const app = Fastify({
  // Log em JSON (o Railway filtra por campo). O log automático de cada requisição fica desligado:
  // o hook onResponse abaixo registra só o que interessa (erros e respostas lentas).
  logger: env.NODE_ENV === 'test' ? false : { level: env.NODE_ENV === 'development' ? 'debug' : env.LOG_LEVEL },
  disableRequestLogging: true,
  // Usa o id que a borda do Railway já gera, para cruzar com o log de HTTP do painel.
  requestIdHeader: 'x-railway-request-id',
  genReqId: () => randomUUID(),
  bodyLimit: 8 * 1024 * 1024,
  trustProxy: env.TRUST_PROXY ?? ((_address: string, hop: number) => hop === 0),
})

// Establish the tenant context at the very root of every request so it
// reliably propagates to all hooks, handlers and the Prisma middleware.
// The auth middleware later fills in the tenantId via setTenant().
app.addHook('onRequest', (_request, _reply, done) => {
  tenantStore.run(createStore(), done)
})

app.addHook('onSend', async (request, reply) => {
  reply.header('x-request-id', request.id)
})

// Uma linha por requisição com erro ou lenta (> 1 s), com a arena: dá para achar o caso de um cliente.
app.addHook('onResponse', async (request, reply) => {
  const ms = Math.round(reply.elapsedTime)
  const slow = ms > 1000
  if (reply.statusCode < 400 && !slow) return
  const line = {
    method: request.method,
    route: request.routeOptions.url ?? request.url.split('?')[0],
    status: reply.statusCode,
    ms,
    tenantId: getTenantId() ?? null,
  }
  if (reply.statusCode >= 500) request.log.error(line, 'erro na requisição')
  else request.log.info(line, slow ? 'requisição lenta' : 'requisição recusada')
})

// Cabeçalhos de segurança (HSTS, X-Frame-Options, etc.). CSP desligado para
// não bloquear respostas de API/JSON consumidas pelo frontend.
app.register(helmet, { contentSecurityPolicy: false })

// Rate limit global (proteção contra flood). Endpoints sensíveis (login,
// reset de senha, agendamento público) têm limites mais rígidos por rota.
app.register(rateLimit, {
  global: true,
  max: 300,
  timeWindow: '1 minute',
  // Usa o IP real quando atrás de proxy (Railway) — configurado via trustProxy.
})

// CORS: se CORS_ORIGINS estiver definido, restringe às origens listadas;
// caso contrário libera (dev — em produção env.ts exige a variável). A API
// usa token Bearer, não cookies, então credentials não é necessário.
const allowedOrigins = env.CORS_ORIGINS
  ? env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
  : null
app.register(cors, {
  origin: allowedOrigins ?? true,
  // @fastify/cors 10+ libera por padrão só GET/HEAD/POST; o painel usa PUT, PATCH e DELETE.
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
})

app.setErrorHandler(errorHandler)

// Healthcheck do Railway: confere também o banco. Se o Postgres cair, responde 503
// (o Railway não promove um deploy sem banco).
app.get('/health', async (_request, reply) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    return { status: 'ok', timestamp: new Date().toISOString() }
  } catch {
    return reply.status(503).send({ status: 'error', db: 'unreachable', timestamp: new Date().toISOString() })
  }
})

async function start() {
  try {
    // Aguardado: parte das rotas (inclusive as do CRM) é registrada depois do import dinâmico do WhatsApp.
    await registerRoutes(app)
    await app.listen({ port: env.PORT, host: '0.0.0.0' })
    console.log(`Server running on http://localhost:${env.PORT}`)
    startReminderScheduler()
    startRotatingOrdersScheduler()
    startBookingOrdersScheduler()
    startTenantExpiryScheduler()
    startRentalBookingScheduler()
    startCrmSupportSync()
    startSiteLeadRetry()
  } catch (err) {
    app.log.error(err)
    await prisma.$disconnect()
    process.exit(1)
  }
}

process.on('SIGINT', async () => {
  await prisma.$disconnect()
  process.exit(0)
})

process.on('SIGTERM', async () => {
  stopCrmSupportSync()
  stopSiteLeadRetry()
  await app.close()
  await prisma.$disconnect()
  process.exit(0)
})

start()
