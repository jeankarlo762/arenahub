import { create } from 'zustand'
import { isLgViewport } from '../utils/breakpoints'

export type ThemePreference = 'light' | 'dark' | 'system'

interface UIState {
  sidebarOpen: boolean
  theme: ThemePreference
  // Tema efetivo (já resolvido pra light/dark); mantido pra quem só precisa do booleano.
  darkMode: boolean
  toggleSidebar: () => void
  setSidebarOpen: (open: boolean) => void
  setTheme: (theme: ThemePreference) => void
  toggleDarkMode: () => void
}

const STORAGE_KEY = 'theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')

// Marca que o navegador já recebeu o visual Pulso (escuro por padrão). Na primeira visita depois da
// troca, o tema volta para o escuro uma única vez; depois disso vale o que a pessoa escolher.
const VISUAL_KEY = 'arenahub:visual'

function readSaved(): ThemePreference {
  try {
    if (localStorage.getItem(VISUAL_KEY) !== 'pulso') {
      localStorage.setItem(VISUAL_KEY, 'pulso')
      localStorage.setItem(STORAGE_KEY, 'dark')
      return 'dark'
    }
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
    // Migra a chave antiga (boolean "darkMode") do toggle binário anterior.
    const legacy = localStorage.getItem('darkMode')
    if (legacy === 'true') return 'dark'
    if (legacy === 'false') return 'light'
  } catch { /* localStorage indisponível */ }
  // Visual Pulso: escuro por padrão para quem ainda não escolheu um tema.
  return 'dark'
}

function resolveDark(theme: ThemePreference): boolean {
  return theme === 'dark' || (theme === 'system' && media.matches)
}

function applyTheme(theme: ThemePreference): boolean {
  const dark = resolveDark(theme)
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  return dark
}

const initial = readSaved()
const initialDark = applyTheme(initial)

export const useUIStore = create<UIState>((set, get) => ({
  // No celular/tablet (< lg) a sidebar é um drawer sobreposto: começa fechada.
  sidebarOpen: isLgViewport(),
  theme: initial,
  darkMode: initialDark,

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  setTheme: (theme) => {
    try { localStorage.setItem(STORAGE_KEY, theme) } catch { /* ignore */ }
    set({ theme, darkMode: applyTheme(theme) })
  },

  toggleDarkMode: () => get().setTheme(get().darkMode ? 'light' : 'dark'),
}))

// No modo "Sistema", acompanha a troca de tema do sistema operacional em tempo real.
media.addEventListener('change', () => {
  const { theme } = useUIStore.getState()
  if (theme === 'system') useUIStore.setState({ darkMode: applyTheme('system') })
})
