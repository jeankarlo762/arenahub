import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { prisma } from '../config/database'
import { hashPassword } from '../utils/password'
import { authenticate, requireAdmin } from '../middlewares/auth'

const createUserSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  email: z.string().email('Email inválido').transform((v) => v.toLowerCase().trim()),
  password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres'),
  role: z.enum(['ADMIN', 'OPERATOR'], { errorMap: () => ({ message: 'Cargo inválido. Use ADMIN ou OPERATOR' }) }).default('OPERATOR'),
})

const updateUserSchema = z.object({
  active: z.boolean().optional(),
  name: z.string().min(1, 'Nome não pode ser vazio').optional(),
  role: z.enum(['ADMIN', 'OPERATOR'], { errorMap: () => ({ message: 'Cargo inválido. Use ADMIN ou OPERATOR' }) }).optional(),
  password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres').optional(),
})

export async function userRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)

  app.get('/', { preHandler: [requireAdmin] }, async (req: FastifyRequest, reply: FastifyReply) => {
    const users = await prisma.user.findMany({
      where: { tenantId: req.user.tenantId },
      select: { id: true, name: true, email: true, role: true, active: true, createdAt: true, updatedAt: true },
      orderBy: { name: 'asc' },
    })
    return reply.send(users)
  })

  app.post('/', { preHandler: [requireAdmin] }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.user.tenantId) {
      reply.status(400).send({
        error: true,
        message: 'Esta rota exige um usuário vinculado a uma arena; use /api/superadmin/tenants/:id/users',
        code: 'BAD_REQUEST',
      })
      return
    }
    const input = createUserSchema.parse(req.body)
    // Email is globally unique (used for login), so check across all tenants.
    const existing = await prisma.user.findUnique({ where: { email: input.email } })
    if (existing) {
      reply.status(409).send({ error: true, message: 'Email já cadastrado', code: 'CONFLICT' })
      return
    }
    const passwordHash = await hashPassword(input.password)
    const user = await prisma.user.create({
      data: { name: input.name, email: input.email, passwordHash, role: input.role, tenantId: req.user.tenantId },
      select: { id: true, name: true, email: true, role: true, active: true, createdAt: true },
    })
    return reply.status(201).send(user)
  })

  app.patch<{ Params: { id: string } }>('/:id', { preHandler: [requireAdmin] }, async (req, reply: FastifyReply) => {
    const input = updateUserSchema.parse(req.body)
    // Ownership guard: only users in the caller's tenant can be edited.
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { tenantId: true, role: true },
    })
    if (!target || target.role === 'SUPERADMIN' || target.tenantId !== req.user.tenantId) {
      reply.status(404).send({ error: true, message: 'Usuário não encontrado', code: 'NOT_FOUND' })
      return
    }
    const { password, ...rest } = input
    const data: Record<string, unknown> = { ...rest }
    if (password) data.passwordHash = await hashPassword(password)

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data,
      select: { id: true, name: true, email: true, role: true, active: true },
    })
    return reply.send(user)
  })
}
