import type { FastifyReply, FastifyRequest } from 'fastify'
import { env } from '../config/env'
import { refreshTokenExpiry } from '../security/token'

// O refresh token (validade de 7 dias) fica num cookie httpOnly: o JavaScript da página não consegue
// lê-lo, então uma falha de XSS não rouba a sessão. O access token (15 min) fica só na memória do app.
export const SESSION_COOKIE = 'arenahub_rt'
const COOKIE_PATH = '/api/auth'

// Cabeçalho exigido junto com o cookie: força o preflight do CORS, então um site de fora não consegue
// disparar /auth/refresh com o cookie do usuário (proteção contra CSRF).
export const SESSION_HEADER = 'x-arenahub-session'

export function setSessionCookie(reply: FastifyReply, refreshToken: string): void {
  reply.setCookie(SESSION_COOKIE, refreshToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: COOKIE_PATH,
    expires: refreshTokenExpiry(refreshToken),
  })
}

export function clearSessionCookie(reply: FastifyReply): void {
  reply.clearCookie(SESSION_COOKIE, { path: COOKIE_PATH, sameSite: 'strict', secure: env.NODE_ENV === 'production', httpOnly: true })
}

/**
 * Refresh token da requisição: do cookie (app novo, exige o cabeçalho anti-CSRF) ou do corpo (apps
 * abertos antes desta versão, que ainda guardam o token; somem quando a sessão deles renovar).
 */
export function readRefreshToken(request: FastifyRequest): string | null {
  const fromCookie = request.cookies?.[SESSION_COOKIE]
  if (fromCookie && request.headers[SESSION_HEADER] === '1') return fromCookie
  const body = request.body as { refreshToken?: unknown } | undefined
  return typeof body?.refreshToken === 'string' && body.refreshToken ? body.refreshToken : null
}
