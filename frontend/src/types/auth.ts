export interface User {
  id: string
  name: string
  email: string
  role: 'ADMIN' | 'OPERATOR' | 'SUPERADMIN'
  phone?: string | null
  active: boolean
  createdAt: string
  /** Prazo de expiração do login temporário da PRÓPRIA arena do usuário (null = permanente ou SUPERADMIN). */
  tenantTrialExpiresAt?: string | null
}

export interface LoginResponse {
  accessToken: string
  refreshToken: string
  user: Pick<User, 'id' | 'name' | 'email' | 'role'>
}
