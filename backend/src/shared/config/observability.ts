import * as Sentry from '@sentry/node'
import { env } from './env'

let sentryOn = false

/** Liga o Sentry só quando SENTRY_DSN está definido (sem ele, nada é enviado para fora). */
export function initObservability(): void {
  if (!env.SENTRY_DSN || sentryOn) return
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    // Sem rastreamento de desempenho: só erros, para não gastar a cota do plano gratuito.
    tracesSampleRate: 0,
    // Não envia dados de cliente da arena (LGPD): sem usuário, cookies, cabeçalhos, corpo,
    // parâmetros de URL, valores de consulta ao banco nem variáveis do código. Só o erro e onde ocorreu.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
  })
  sentryOn = true
}

/** Registra um erro inesperado (500) no Sentry, com a arena e a rota para achar o caso. */
export function captureError(err: unknown, context: { tenantId?: string | null; route?: string; requestId?: string }): void {
  if (!sentryOn) return
  Sentry.withScope((scope) => {
    if (context.tenantId) scope.setTag('tenantId', context.tenantId)
    if (context.route) scope.setTag('route', context.route)
    if (context.requestId) scope.setTag('requestId', context.requestId)
    Sentry.captureException(err)
  })
}
