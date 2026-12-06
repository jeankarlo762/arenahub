import { FastifyInstance, FastifyReply } from 'fastify'
import { env } from '../shared/config/env'
import { handleGoogleCallback } from '../services/email.service'

// Sem CRM_FRONTEND_URL não há para onde devolver o navegador (a tela de e-mail
// fica no módulo ArenaHub do CRM): responde uma página simples com o resultado.
function finish(reply: FastifyReply, result: { ok: true } | { ok: false; error: string }) {
  if (env.CRM_FRONTEND_URL) {
    const panel = `${env.CRM_FRONTEND_URL.replace(/\/$/, '')}/arenahub/integracoes`
    return reply.redirect(result.ok ? `${panel}?email_connected=1` : `${panel}?email_error=${encodeURIComponent(result.error)}`)
  }
  const text = result.ok
    ? 'Gmail conectado. Pode fechar esta aba e voltar ao CRM.'
    : 'Não foi possível conectar o Gmail. Volte ao CRM e tente de novo.'
  return reply
    .status(result.ok ? 200 : 400)
    .type('text/html; charset=utf-8')
    .send(`<!doctype html><meta charset="utf-8"><title>Gmail</title><p style="font-family:sans-serif;padding:24px">${text}</p>`)
}

// Rotas PÚBLICAS da integração de e-mail. O callback do OAuth do Google é
// aberto pelo navegador (redirect), então não pode exigir o header de auth.
// A proteção contra CSRF vem do parâmetro `state` assinado (validado no serviço).
export async function emailRoutes(app: FastifyInstance) {
  app.get('/oauth/callback', async (request, reply) => {
    const { code, state, error } = request.query as { code?: string; state?: string; error?: string }

    if (error || !code || !state) return finish(reply, { ok: false, error: error || 'missing_code' })

    try {
      await handleGoogleCallback(code, state)
      return finish(reply, { ok: true })
    } catch (err: unknown) {
      return finish(reply, { ok: false, error: (err as { message?: string }).message ?? 'callback_failed' })
    }
  })
}
