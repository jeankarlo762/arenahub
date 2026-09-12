export interface ModulesConfig {
  admin: string[]
  operator: string[]
}

export const ALL_MODULES = [
  { key: 'courts',       label: 'Quadras' },
  { key: 'bookings',     label: 'Agendamentos' },
  { key: 'tournaments',  label: 'Torneios' },
  { key: 'clients',      label: 'Clientes' },
  { key: 'rentals',      label: 'Mensalistas' },
  { key: 'bar',          label: 'Bar' },
  { key: 'comandas',     label: 'Comandas' },
  { key: 'financial',    label: 'Financeiro' },
  { key: 'reports',      label: 'Relatórios' },
  { key: 'marketing',    label: 'Marketing' },
  { key: 'landingpage',  label: 'Landing Page' },
  { key: 'auto_booking', label: 'Agend. Automático' },
  { key: 'audit',        label: 'Auditoria' },
  { key: 'settings',     label: 'Configurações' },
]

export const DEFAULT_MODULES_CONFIG: ModulesConfig = {
  admin:    ALL_MODULES.map((m) => m.key),
  operator: ['courts', 'bookings', 'tournaments', 'clients', 'rentals', 'comandas'],
}

// Módulos criados depois que as arenas já tinham configuração salva. Como a
// configuração é uma lista de permitidos, sem isso um módulo novo nasceria
// invisível para todo mundo — o super admin ainda pode desmarcá-lo depois.
const NEW_MODULES_ON_BY_DEFAULT = ['marketing', 'landingpage']

export function parseModulesConfig(raw: string | null | undefined): ModulesConfig {
  if (!raw) return DEFAULT_MODULES_CONFIG
  try {
    const parsed = JSON.parse(raw) as ModulesConfig
    return {
      admin: withNewModules(parsed.admin ?? []),
      operator: parsed.operator ?? [],
    }
  } catch {
    return DEFAULT_MODULES_CONFIG
  }
}

function withNewModules(admin: string[]): string[] {
  const missing = NEW_MODULES_ON_BY_DEFAULT.filter((key) => !admin.includes(key))
  return missing.length > 0 ? [...admin, ...missing] : admin
}
