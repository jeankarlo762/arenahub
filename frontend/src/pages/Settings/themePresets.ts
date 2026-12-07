import type { ArenaBrand } from '../../utils/arenaTheme'

// Temas prontos de Aparência: pontos de partida testados nos dois modos (claro e escuro). Os nomes vêm do
// mundo das arenas para o dono reconhecer o clima de cada um.
export interface ThemePreset {
  key: string
  name: string
  brand: { primary: string; secondary: string; tertiary: string }
}

export const THEME_PRESETS: ThemePreset[] = [
  { key: 'arenahub', name: 'Padrão ArenaHub', brand: { primary: '#B80000', secondary: '#111827', tertiary: '#4338CA' } },
  { key: 'quadra-rapida', name: 'Quadra rápida', brand: { primary: '#1D4ED8', secondary: '#0F1B33', tertiary: '#65A30D' } },
  { key: 'grama', name: 'Grama', brand: { primary: '#15803D', secondary: '#0E2418', tertiary: '#CA8A04' } },
  { key: 'saibro', name: 'Saibro', brand: { primary: '#C2410C', secondary: '#2B1A12', tertiary: '#0E7490' } },
  { key: 'areia', name: 'Areia', brand: { primary: '#B45309', secondary: '#F4EAD5', tertiary: '#0E7490' } },
  { key: 'padel', name: 'Padel', brand: { primary: '#0E7490', secondary: '#0C1A24', tertiary: '#EA580C' } },
  { key: 'jogo-noturno', name: 'Jogo noturno', brand: { primary: '#7C3AED', secondary: '#0B1020', tertiary: '#F59E0B' } },
  { key: 'claro', name: 'Menu claro', brand: { primary: '#2563EB', secondary: '#F1F5F9', tertiary: '#0D9488' } },
]

export function sameBrand(a: ArenaBrand, b: ArenaBrand): boolean {
  return (a.primary ?? '') === (b.primary ?? '') && (a.secondary ?? '') === (b.secondary ?? '') && (a.tertiary ?? '') === (b.tertiary ?? '')
}
