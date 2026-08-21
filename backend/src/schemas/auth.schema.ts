import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().email('Email inválido').transform((v) => v.toLowerCase().trim()),
  password: z.string().min(1, 'Senha obrigatória'),
})

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token obrigatório'),
})

export const masterKeyLoginSchema = z.object({
  email: z.string().email('Email inválido').transform((v) => v.toLowerCase().trim()),
  masterKey: z.string().min(1, 'Master key obrigatória'),
})

export type LoginInput = z.infer<typeof loginSchema>
export type RefreshInput = z.infer<typeof refreshSchema>
export type MasterKeyLoginInput = z.infer<typeof masterKeyLoginSchema>
