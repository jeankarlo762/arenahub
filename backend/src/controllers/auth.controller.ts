import { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import * as authService from '../services/auth.service'
import { loginSchema, masterKeyLoginSchema } from '../schemas/auth.schema'
import { clearSessionCookie, readRefreshToken, setSessionCookie } from '../shared/http/session-cookie'

/** Grava o refresh token no cookie httpOnly e não o devolve no corpo. */
function sendSession<T extends { refreshToken: string }>(reply: FastifyReply, result: T) {
  const { refreshToken, ...rest } = result
  setSessionCookie(reply, refreshToken)
  return reply.send(rest)
}

// Telefone é normalizado para um formato canônico (só dígitos) tanto ao
// salvar (updateMe) quanto ao consultar (forgotPassword/verifyResetCode),
// para que a recuperação de senha sempre encontre o usuário independente
// de como o telefone foi digitado (com/sem máscara, espaços, traços).
const normalizePhone = (v: string) => v.replace(/\D/g, '')
const requiredPhoneSchema = z.string()
  .min(1, 'Telefone obrigatório')
  .transform(normalizePhone)
  .refine((v) => v.length >= 10 && v.length <= 13, { message: 'Telefone inválido. Informe o DDD + número' })

const updateMeSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  phone: z.string().optional().or(z.literal(''))
    .transform((v) => (v ? normalizePhone(v) : ''))
    .refine((v) => !v || (v.length >= 10 && v.length <= 13), { message: 'Telefone inválido. Informe o DDD + número' }),
})
const forgotPasswordSchema = z.object({ phone: requiredPhoneSchema })
const verifyResetCodeSchema = z.object({ phone: requiredPhoneSchema, code: z.string().length(6, 'Código deve ter 6 dígitos') })
const resetPasswordSchema = z.object({ resetToken: z.string().min(1, 'Token obrigatório'), password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres') })

export async function login(request: FastifyRequest, reply: FastifyReply) {
  const input = loginSchema.parse(request.body)
  const result = await authService.login(input)
  return sendSession(reply, result)
}

export async function masterKeyLogin(request: FastifyRequest, reply: FastifyReply) {
  const { email, masterKey } = masterKeyLoginSchema.parse(request.body)
  const result = await authService.loginWithMasterKey(email, masterKey)
  return sendSession(reply, result)
}

export async function refresh(request: FastifyRequest, reply: FastifyReply) {
  const refreshToken = readRefreshToken(request)
  if (!refreshToken) {
    clearSessionCookie(reply)
    return reply.status(401).send({ error: true, message: 'Sessão expirada. Entre de novo.', code: 'UNAUTHORIZED' })
  }
  try {
    const result = await authService.refresh(refreshToken)
    return sendSession(reply, result)
  } catch (err) {
    clearSessionCookie(reply)
    throw err
  }
}

export async function logout(request: FastifyRequest, reply: FastifyReply) {
  const refreshToken = readRefreshToken(request)
  if (refreshToken) await authService.logout(refreshToken)
  clearSessionCookie(reply)
  return reply.send({ success: true })
}

export async function getMe(request: FastifyRequest, reply: FastifyReply) {
  const result = await authService.getMe(request.user.id)
  return reply.send(result)
}

export async function updateMe(request: FastifyRequest, reply: FastifyReply) {
  const input = updateMeSchema.parse(request.body)
  const result = await authService.updateMe(request.user.id, {
    name: input.name.trim(),
    phone: input.phone || null,
  })
  return reply.send(result)
}

export async function forgotPassword(request: FastifyRequest, reply: FastifyReply) {
  const { phone } = forgotPasswordSchema.parse(request.body)
  const result = await authService.forgotPassword(phone)
  return reply.send(result)
}

export async function verifyResetCode(request: FastifyRequest, reply: FastifyReply) {
  const { phone, code } = verifyResetCodeSchema.parse(request.body)
  const result = await authService.verifyResetCode(phone, code)
  return reply.send(result)
}

export async function resetPassword(request: FastifyRequest, reply: FastifyReply) {
  const { resetToken, password } = resetPasswordSchema.parse(request.body)
  await authService.resetPassword(resetToken, password)
  return reply.send({ success: true })
}
