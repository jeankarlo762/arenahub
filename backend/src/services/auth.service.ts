import crypto from 'node:crypto'
import { prisma } from '../shared/config/database'
import { comparePassword, hashPassword } from '../shared/security/password'
import { signAccessToken, signRefreshToken, verifyRefreshToken, verifyAccessToken, hashToken, refreshTokenExpiry, TokenPayload } from '../shared/security/token'
import { LoginInput } from '../schemas/auth.schema'
import { sendSms } from './sms.service'

// Refresh tokens ficam no Postgres (só o hash), não em memória: sobrevivem a
// deploys e funcionam com mais de uma réplica. Tokens vencidos são limpos
// de forma oportunista a cada emissão.
async function storeRefreshToken(token: string, userId: string): Promise<void> {
  await prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: new Date() } } })
  await prisma.refreshToken.create({
    data: { tokenHash: hashToken(token), userId, expiresAt: refreshTokenExpiry(token) },
  })
}

// Consome o token de forma atômica: só uma chamada concorrente consegue apagá-lo.
async function consumeRefreshToken(token: string): Promise<boolean> {
  const { count } = await prisma.refreshToken.deleteMany({ where: { tokenHash: hashToken(token) } })
  return count === 1
}

const MAX_RESET_ATTEMPTS = 5

// Fixed dummy hash compared against when the email doesn't exist, so a
// failed login takes roughly the same time whether or not the account is
// registered — closes the timing side-channel used to enumerate emails.
const DUMMY_PASSWORD_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8kGXOUOgHDzQOZ3fVdX5EiRZUKfjIu'

type SessionUser = { id: string; name: string; email: string; role: string }

async function issueSession(user: SessionUser) {
  const payload: TokenPayload = { sub: user.id, email: user.email, role: user.role }
  const accessToken = signAccessToken(payload)
  const refreshToken = signRefreshToken(payload)

  await storeRefreshToken(refreshToken, user.id)

  return {
    accessToken,
    refreshToken,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  }
}

// Confere a senha digitada contra a master key atual (definida no módulo
// ArenaHub do CRM). Sem master key configurada, nunca confere.
async function matchesMasterKey(candidate: string): Promise<boolean> {
  const master = await prisma.masterKey.findFirst({ orderBy: { createdAt: 'desc' } })
  return !!master && (await comparePassword(candidate, master.keyHash))
}

// Acesso de suporte: sempre deixa rastro em AuditLog.
async function auditMasterKeyLogin(user: SessionUser & { tenantId: string }) {
  try {
    await prisma.auditLog.create({
      data: {
        tenantId: user.tenantId,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: 'MASTER_KEY_LOGIN',
        entity: 'Auth',
        entityId: user.id,
        summary: `Acesso via master key à conta de ${user.name} (${user.email})`,
      },
    })
  } catch {
    // Never block login if the audit write fails
  }
}

// Login normal da arena. A tela de login só tem e-mail e senha, então a
// master key é aceita no campo de senha: se a senha do usuário não confere,
// tenta a master key (como o módulo Segurança do CRM orienta a equipe).
export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: { tenant: { select: { active: true } } },
  })

  if (!user) {
    await comparePassword(input.password, DUMMY_PASSWORD_HASH)
    throw Object.assign(new Error('Credenciais inválidas'), { statusCode: 401 })
  }

  const valid = await comparePassword(input.password, user.passwordHash)
  if (!valid) {
    // Mesmas regras do POST /auth/masterkey: só contas de arena, e o acesso
    // de suporte ignora active/tenant.active.
    if (user.tenantId && (await matchesMasterKey(input.password))) {
      await auditMasterKeyLogin({ ...user, tenantId: user.tenantId })
      return issueSession(user)
    }
    throw Object.assign(new Error('Credenciais inválidas'), { statusCode: 401 })
  }

  if (!user.active) {
    throw Object.assign(new Error('Credenciais inválidas'), { statusCode: 401 })
  }
  // Só contas de arena entram aqui; a administração das arenas fica no CRM MK.
  if (!user.tenantId) {
    throw Object.assign(new Error('O painel Super Admin agora fica no CRM MK (módulo ArenaHub). Esta conta não tem arena vinculada.'), { statusCode: 403 })
  }
  // Block access when the user's arena (tenant) is deactivated.
  if (user.tenant && !user.tenant.active) {
    throw Object.assign(
      new Error('Arena desativada. Acesso bloqueado — contate o suporte.'),
      { statusCode: 403 },
    )
  }

  return issueSession(user)
}

// Suporte: entra em qualquer conta de arena usando a master key definida no
// módulo ArenaHub do CRM, em vez da senha do próprio usuário. Nunca funciona
// para contas sem arena, ignora o status active/tenant.active (acesso de
// suporte deve sempre funcionar) e sempre deixa rastro em AuditLog.
export async function loginWithMasterKey(email: string, masterKey: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { tenant: { select: { active: true } } },
  })

  if (!user || !user.tenantId) {
    // Compara contra o hash dummy mesmo quando o usuário não existe (ou não
    // tem arena) para não vazar essa informação por timing.
    await comparePassword(masterKey, DUMMY_PASSWORD_HASH)
    throw Object.assign(new Error('Credenciais inválidas'), { statusCode: 401 })
  }

  if (!(await matchesMasterKey(masterKey))) {
    throw Object.assign(new Error('Credenciais inválidas'), { statusCode: 401 })
  }

  await auditMasterKeyLogin({ ...user, tenantId: user.tenantId })
  return issueSession(user)
}

export async function refresh(token: string) {
  let payload: TokenPayload
  try {
    payload = verifyRefreshToken(token)
  } catch {
    await consumeRefreshToken(token)
    throw Object.assign(new Error('Refresh token expirado'), { statusCode: 401 })
  }

  // Rotação: o token só vale uma vez. Se já foi usado/revogado, recusa.
  if (!(await consumeRefreshToken(token))) {
    throw Object.assign(new Error('Refresh token inválido'), { statusCode: 401 })
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: { tenant: { select: { active: true } } },
  })
  if (!user || !user.active) {
    throw Object.assign(new Error('Usuário inativo'), { statusCode: 401 })
  }
  if (!user.tenantId) {
    throw Object.assign(new Error('Usuário sem arena vinculada'), { statusCode: 403 })
  }
  if (user.tenant && !user.tenant.active) {
    throw Object.assign(new Error('Arena desativada. Acesso bloqueado — contate o suporte.'), { statusCode: 403 })
  }

  const newPayload: TokenPayload = { sub: user.id, email: user.email, role: user.role }
  const accessToken = signAccessToken(newPayload)
  const refreshToken = signRefreshToken(newPayload)

  await storeRefreshToken(refreshToken, user.id)

  return { accessToken, refreshToken }
}

export async function logout(token: string): Promise<void> {
  await consumeRefreshToken(token)
}

export async function getMe(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, name: true, email: true, role: true, phone: true, active: true, createdAt: true,
      tenant: { select: { modulesConfig: true, trialExpiresAt: true } },
    },
  })

  if (!user) {
    throw Object.assign(new Error('Usuário não encontrado'), { statusCode: 404 })
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    active: user.active,
    createdAt: user.createdAt,
    modulesConfig: user.tenant?.modulesConfig ?? null,
    tenantTrialExpiresAt: user.tenant?.trialExpiresAt ?? null,
  }
}

export async function updateMe(userId: string, data: { name: string; phone?: string | null }) {
  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { name: data.name, phone: data.phone || null },
      select: { id: true, name: true, email: true, role: true, phone: true },
    })
    return user
  } catch (err: unknown) {
    const e = err as { code?: string }
    if (e.code === 'P2002') {
      throw Object.assign(new Error('Este telefone já está em uso'), { statusCode: 409 })
    }
    throw err
  }
}

export async function forgotPassword(phone: string): Promise<{ sent: boolean }> {
  const user = await prisma.user.findFirst({ where: { phone } })
  // Always respond "sent" to avoid phone number enumeration
  if (!user || !user.active) return { sent: true }

  const code = crypto.randomInt(100000, 999999).toString()
  const codeHash = await hashPassword(code)
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000)

  await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } })
  await prisma.passwordResetToken.create({ data: { userId: user.id, codeHash, expiresAt } })

  try {
    await sendSms(phone, `ArenaHub: Seu código de recuperação é ${code}. Válido por 10 minutos. Não compartilhe.`)
  } catch (err) {
    await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } })
    throw err
  }

  return { sent: true }
}

export async function verifyResetCode(phone: string, code: string): Promise<{ resetToken: string }> {
  const user = await prisma.user.findFirst({ where: { phone } })
  if (!user) {
    throw Object.assign(new Error('Código inválido ou expirado'), { statusCode: 400 })
  }

  const token = await prisma.passwordResetToken.findFirst({
    where: { userId: user.id, used: false, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  })

  if (!token || token.attempts >= MAX_RESET_ATTEMPTS) {
    throw Object.assign(new Error('Código inválido ou expirado'), { statusCode: 400 })
  }

  if (!(await comparePassword(code, token.codeHash))) {
    // Limita tentativas por código: após MAX_RESET_ATTEMPTS erros ele é invalidado.
    await prisma.passwordResetToken.update({
      where: { id: token.id },
      data: { attempts: { increment: 1 }, ...(token.attempts + 1 >= MAX_RESET_ATTEMPTS ? { used: true } : {}) },
    })
    throw Object.assign(new Error('Código inválido ou expirado'), { statusCode: 400 })
  }

  await prisma.passwordResetToken.update({ where: { id: token.id }, data: { used: true } })

  const resetToken = signAccessToken({ sub: user.id, email: user.email, role: 'RESET' })
  return { resetToken }
}

export async function resetPassword(resetToken: string, newPassword: string): Promise<void> {
  let payload: TokenPayload
  try {
    payload = verifyAccessToken(resetToken)
  } catch {
    throw Object.assign(new Error('Token inválido ou expirado'), { statusCode: 400 })
  }

  if (payload.role !== 'RESET') {
    throw Object.assign(new Error('Token inválido'), { statusCode: 400 })
  }

  const passwordHash = await hashPassword(newPassword)
  await prisma.user.update({ where: { id: payload.sub }, data: { passwordHash } })
}
