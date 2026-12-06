import { describe, it, expect, vi, beforeEach } from 'vitest'

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), findFirst: vi.fn() },
  refreshToken: { create: vi.fn(), deleteMany: vi.fn() },
  passwordResetToken: { findFirst: vi.fn(), update: vi.fn() },
  masterKey: { findFirst: vi.fn() },
  auditLog: { create: vi.fn() },
}))
vi.mock('../shared/config/database', () => ({ prisma: db }))
vi.mock('./sms.service', () => ({ sendSms: vi.fn() }))

import { refresh, logout, verifyResetCode, login, loginWithMasterKey } from './auth.service'
import { signRefreshToken, hashToken } from '../shared/security/token'
import { hashPassword } from '../shared/security/password'

const payload = { sub: 'u1', email: 'a@a.com', role: 'ADMIN' }
const activeUser = { id: 'u1', email: 'a@a.com', role: 'ADMIN', active: true, tenantId: 't1', tenant: { active: true } }

beforeEach(() => {
  vi.clearAllMocks()
  db.refreshToken.create.mockResolvedValue({})
  db.refreshToken.deleteMany.mockResolvedValue({ count: 1 })
  db.user.findUnique.mockResolvedValue(activeUser)
})

describe('refresh token (persistido no banco)', () => {
  it('rotaciona: consome o token usado e grava o novo (só o hash)', async () => {
    const old = signRefreshToken(payload)
    const res = await refresh(old)
    expect(res.refreshToken).not.toBe(old)
    expect(db.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { tokenHash: hashToken(old) } })
    const stored = db.refreshToken.create.mock.calls[0][0].data
    expect(stored.tokenHash).toBe(hashToken(res.refreshToken))
    expect(stored.tokenHash).not.toBe(res.refreshToken)
  })

  it('recusa token já usado ou revogado (reuso)', async () => {
    db.refreshToken.deleteMany.mockResolvedValue({ count: 0 })
    await expect(refresh(signRefreshToken(payload))).rejects.toMatchObject({ statusCode: 401 })
    expect(db.refreshToken.create).not.toHaveBeenCalled()
  })

  it('recusa token com assinatura inválida', async () => {
    await expect(refresh('lixo.lixo.lixo')).rejects.toMatchObject({ statusCode: 401 })
  })

  it('recusa usuário inativo', async () => {
    db.user.findUnique.mockResolvedValue({ ...activeUser, active: false })
    await expect(refresh(signRefreshToken(payload))).rejects.toMatchObject({ statusCode: 401 })
  })

  it('bloqueia arena desativada com 403', async () => {
    db.user.findUnique.mockResolvedValue({ ...activeUser, tenant: { active: false } })
    await expect(refresh(signRefreshToken(payload))).rejects.toMatchObject({ statusCode: 403 })
  })

  it('recusa conta sem arena (antigo super admin) com 403', async () => {
    db.user.findUnique.mockResolvedValue({ ...activeUser, role: 'SUPERADMIN', tenantId: null, tenant: null })
    await expect(refresh(signRefreshToken(payload))).rejects.toMatchObject({ statusCode: 403 })
    expect(db.refreshToken.create).not.toHaveBeenCalled()
  })

  it('dois tokens emitidos no mesmo segundo são diferentes', () => {
    expect(signRefreshToken(payload)).not.toBe(signRefreshToken(payload))
  })

  it('logout apaga o hash do token', async () => {
    await logout('qualquer')
    expect(db.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { tokenHash: hashToken('qualquer') } })
  })
})

describe('código de recuperação de senha', () => {
  const user = { id: 'u1', email: 'a@a.com' }
  beforeEach(() => db.user.findFirst.mockResolvedValue(user))

  it('conta tentativa errada e invalida o código na 5ª', async () => {
    db.passwordResetToken.findFirst.mockResolvedValue({ id: 't1', codeHash: await hashPassword('123456'), attempts: 4 })
    await expect(verifyResetCode('11999999999', '000000')).rejects.toMatchObject({ statusCode: 400 })
    expect(db.passwordResetToken.update).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: { attempts: { increment: 1 }, used: true },
    })
  })

  it('recusa sem nem comparar quando já estourou as tentativas', async () => {
    db.passwordResetToken.findFirst.mockResolvedValue({ id: 't1', codeHash: await hashPassword('123456'), attempts: 5 })
    await expect(verifyResetCode('11999999999', '123456')).rejects.toMatchObject({ statusCode: 400 })
    expect(db.passwordResetToken.update).not.toHaveBeenCalled()
  })

  it('código certo devolve resetToken e marca como usado', async () => {
    db.passwordResetToken.findFirst.mockResolvedValue({ id: 't1', codeHash: await hashPassword('123456'), attempts: 2 })
    const res = await verifyResetCode('11999999999', '123456')
    expect(res.resetToken).toBeTruthy()
    expect(db.passwordResetToken.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { used: true } })
  })
})

describe('master key no login normal', () => {
  const MASTER = 'Chave-Mestra-123'
  let arenaUser: Record<string, unknown>

  beforeEach(async () => {
    arenaUser = { ...activeUser, name: 'Ana', passwordHash: await hashPassword('senha-da-ana') }
    db.user.findUnique.mockResolvedValue(arenaUser)
    db.masterKey.findFirst.mockResolvedValue({ keyHash: await hashPassword(MASTER) })
    db.auditLog.create.mockResolvedValue({})
  })

  it('entra com o e-mail do usuário e a master key no campo de senha', async () => {
    const res = await login({ email: 'a@a.com', password: MASTER })
    expect(res.user.id).toBe('u1')
    expect(db.auditLog.create.mock.calls[0][0].data.action).toBe('MASTER_KEY_LOGIN')
  })

  it('senha própria continua funcionando e não registra master key', async () => {
    const res = await login({ email: 'a@a.com', password: 'senha-da-ana' })
    expect(res.user.id).toBe('u1')
    expect(db.auditLog.create).not.toHaveBeenCalled()
  })

  it('senha errada sem master key configurada é recusada', async () => {
    db.masterKey.findFirst.mockResolvedValue(null)
    await expect(login({ email: 'a@a.com', password: MASTER })).rejects.toMatchObject({ statusCode: 401 })
  })

  it('senha que não é nem a do usuário nem a master key é recusada', async () => {
    await expect(login({ email: 'a@a.com', password: 'outra' })).rejects.toMatchObject({ statusCode: 401 })
    expect(db.refreshToken.create).not.toHaveBeenCalled()
  })

  it('master key não abre conta sem arena', async () => {
    db.user.findUnique.mockResolvedValue({ ...arenaUser, tenantId: null, tenant: null })
    await expect(login({ email: 'a@a.com', password: MASTER })).rejects.toMatchObject({ statusCode: 401 })
  })

  it('suporte entra mesmo com arena desativada', async () => {
    db.user.findUnique.mockResolvedValue({ ...arenaUser, tenant: { active: false } })
    const res = await login({ email: 'a@a.com', password: MASTER })
    expect(res.user.id).toBe('u1')
  })

  it('POST /auth/masterkey continua funcionando', async () => {
    const res = await loginWithMasterKey('a@a.com', MASTER)
    expect(res.user.id).toBe('u1')
    expect(db.auditLog.create).toHaveBeenCalled()
  })
})
