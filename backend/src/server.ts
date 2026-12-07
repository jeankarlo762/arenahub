import './shared/config/timezone'
import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import { env } from './shared/config/env'
import { registerRoutes } from './routes'
import { errorHandler } from './shared/http/error-handler'
import { prisma } from './shared/config/database'
import { tenantStore, createStore } from './shared/config/tenant-context'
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
const app = Fastify({
  // Em produção loga só warn/error (antes: nada), para dar para investigar falhas.
  logger: env.NODE_ENV === 'development' ? true : env.NODE_ENV === 'test' ? false : { level: 'warn' },
  bodyLimit: 8 * 1024 * 1024,
  trustProxy: env.TRUST_PROXY ?? ((_address: string, hop: number) => hop === 0),
})

// Establish the tenant context at the very root of every request so it
// reliably propagates to all hooks, handlers and the Prisma middleware.
// The auth middleware later fills in the tenantId via setTenant().
app.addHook('onRequest', (_request, _reply, done) => {
  tenantStore.run(createStore(), done)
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
