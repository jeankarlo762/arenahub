import { queryClient } from '../shared/lib/queryClient'
import { create } from 'zustand'
import type { User } from '../types/auth'
import { parseModulesConfig, type ModulesConfig } from '../config/modules'

type StoredUser = Pick<User, 'id' | 'name' | 'email' | 'role' | 'tenantTrialExpiresAt'>

// O refresh token fica num cookie httpOnly que o JavaScript não lê (ver backend
// shared/http/session-cookie.ts). Aqui fica só o access token, em memória: some ao fechar a aba e
// volta sozinho pelo cookie (refreshSession em api/axios.ts). No localStorage fica apenas uma marca
// sem segredo, para saber ao abrir o app que vale a pena tentar renovar a sessão.
const SESSION_HINT = 'arenahub:session'

// Versões antigas guardavam os dois tokens no localStorage. O refresh token antigo é usado uma única
// vez para trocar pelo cookie e então apagado.
const LEGACY_KEYS = ['accessToken', 'refreshToken'] as const
let legacyRefreshToken: string | null = null
try {
  legacyRefreshToken = localStorage.getItem('refreshToken')
  if (legacyRefreshToken) localStorage.setItem(SESSION_HINT, '1')
} catch { /* sem localStorage */ }

export function takeLegacyRefreshToken(): string | null {
  const token = legacyRefreshToken
  legacyRefreshToken = null
  try { LEGACY_KEYS.forEach((k) => localStorage.removeItem(k)) } catch { /* sem localStorage */ }
  return token
}

function hasSessionHint(): boolean {
  try { return localStorage.getItem(SESSION_HINT) === '1' } catch { return false }
}

interface AuthState {
  user: StoredUser | null
  modules: ModulesConfig | null
  accessToken: string | null
  isAuthenticated: boolean
  // Fica false entre "existe uma sessão para retomar" e "já confirmei quem é o usuário" (renovação pelo
  // cookie + /auth/me em AppInit). Enquanto for false, as rotas protegidas (RequireAuth/RequireAdmin em
  // App.tsx) mostram um loading em vez de mandar para o login: sem isso, um F5 ou link direto chutaria
  // o usuário para fora só porque `user` ainda não chegou.
  userLoaded: boolean
  setAuth: (user: AuthState['user'], access: string) => void
  setAccessToken: (access: string) => void
  clearAuth: () => void
  setUser: (data: StoredUser & { modulesConfig?: string | null }) => void
  hasModule: (key: string) => boolean
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  modules: null,
  accessToken: null,
  isAuthenticated: hasSessionHint(),
  userLoaded: !hasSessionHint(),

  setAuth: (user, access) => {
    try { localStorage.setItem(SESSION_HINT, '1') } catch { /* sem localStorage */ }
    // Entrar com outra conta (ou outra arena pela master key) começa sem cache da anterior.
    if (get().user?.id !== user?.id) queryClient.clear()
    set({ user, accessToken: access, isAuthenticated: true, userLoaded: true })
  },

  setAccessToken: (access) => set({ accessToken: access }),

  clearAuth: () => {
    try {
      localStorage.removeItem(SESSION_HINT)
      LEGACY_KEYS.forEach((k) => localStorage.removeItem(k))
    } catch { /* sem localStorage */ }
    // Dados em cache são da arena que saiu: não podem aparecer para quem entrar depois.
    queryClient.clear()
    set({ user: null, modules: null, accessToken: null, isAuthenticated: false, userLoaded: true })
  },

  setUser: ({ modulesConfig, ...user }) => {
    const modules = modulesConfig !== undefined ? parseModulesConfig(modulesConfig) : null
    set({ user, userLoaded: true, ...(modules !== null ? { modules } : {}) })
  },

  hasModule: (key: string) => {
    const { modules, user } = get()
    if (!modules) return false  // still loading — hide until confirmed
    if (user?.role === 'ADMIN') return modules.admin.includes(key)
    if (user?.role === 'OPERATOR') return modules.operator.includes(key)
    return false
  },
}))
