import { create } from 'zustand'
import type { User } from '../types/auth'
import { parseModulesConfig, type ModulesConfig } from '../config/modules'

type StoredUser = Pick<User, 'id' | 'name' | 'email' | 'role' | 'tenantTrialExpiresAt'>

interface AuthState {
  user: StoredUser | null
  modules: ModulesConfig | null
  accessToken: string | null
  refreshToken: string | null
  isAuthenticated: boolean
  // Fica false só na janela entre "já sei que existe um token salvo" e "já
  // confirmei quem é esse usuário" (chamada a /auth/me em AppInit). Enquanto
  // for false, as rotas protegidas (RequireAuth/RequireAdmin/RequireSuperAdmin
  // em App.tsx) devem mostrar um loading em vez de decidir com base em
  // `user`, que ainda pode estar null mesmo com isAuthenticated=true — sem
  // isso, um F5 ou link direto pra qualquer rota protegida chuta o usuário
  // pra fora só porque `user` ainda não chegou.
  userLoaded: boolean
  setAuth: (user: AuthState['user'], access: string, refresh: string) => void
  clearAuth: () => void
  setUser: (data: StoredUser & { modulesConfig?: string | null }) => void
  hasModule: (key: string) => boolean
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  modules: null,
  accessToken: localStorage.getItem('accessToken'),
  refreshToken: localStorage.getItem('refreshToken'),
  isAuthenticated: !!localStorage.getItem('accessToken'),
  userLoaded: !localStorage.getItem('accessToken'),

  setAuth: (user, access, refresh) => {
    localStorage.setItem('accessToken', access)
    localStorage.setItem('refreshToken', refresh)
    set({ user, accessToken: access, refreshToken: refresh, isAuthenticated: true, userLoaded: true })
  },

  clearAuth: () => {
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    set({ user: null, modules: null, accessToken: null, refreshToken: null, isAuthenticated: false, userLoaded: true })
  },

  setUser: ({ modulesConfig, ...user }) => {
    const modules = modulesConfig !== undefined ? parseModulesConfig(modulesConfig) : null
    set({ user, userLoaded: true, ...(modules !== null ? { modules } : {}) })
  },

  hasModule: (key: string) => {
    const { modules, user } = get()
    if (user?.role === 'SUPERADMIN') return true
    if (!modules) return false  // still loading — hide until confirmed
    if (user?.role === 'ADMIN') return modules.admin.includes(key)
    if (user?.role === 'OPERATOR') return modules.operator.includes(key)
    return false
  },
}))
