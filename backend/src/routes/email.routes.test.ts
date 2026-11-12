import { describe, it, expect, vi, beforeEach } from 'vitest'
import Fastify from 'fastify'

const email = vi.hoisted(() => ({ handleGoogleCallback: vi.fn() }))
vi.mock('../services/email.service', () => email)

import { env } from '../shared/config/env'
import { emailRoutes } from './email.routes'

const call = async (qs: string) => {
  const a = Fastify()
  await a.register(emailRoutes, { prefix: '/api/email' })
  return a.inject({ method: 'GET', url: `/api/email/oauth/callback${qs}` })
}

beforeEach(() => vi.clearAllMocks())

describe('retorno do OAuth do Gmail global', () => {
  it('com CRM_FRONTEND_URL: volta para a tela de integrações do CRM', async () => {
    Object.assign(env, { CRM_FRONTEND_URL: 'https://crm.exemplo.com/' })
    email.handleGoogleCallback.mockResolvedValue(undefined)
    const ok = await call('?code=c&state=s')
    expect(ok.statusCode).toBe(302)
    expect(ok.headers.location).toBe('https://crm.exemplo.com/arenahub/integracoes?email_connected=1')

    const denied = await call('?error=access_denied')
    expect(denied.headers.location).toBe('https://crm.exemplo.com/arenahub/integracoes?email_error=access_denied')
  })

  it('sem CRM_FRONTEND_URL: mostra o resultado numa página, em vez de mandar para uma rota que não existe', async () => {
    Object.assign(env, { CRM_FRONTEND_URL: undefined })
    email.handleGoogleCallback.mockResolvedValue(undefined)
    const ok = await call('?code=c&state=s')
    expect(ok.statusCode).toBe(200)
    expect(ok.body).toContain('Gmail conectado')

    email.handleGoogleCallback.mockRejectedValue(new Error('state inválido'))
    const bad = await call('?code=c&state=s')
    expect(bad.statusCode).toBe(400)
    expect(bad.body).not.toContain('state inválido')
  })
})
