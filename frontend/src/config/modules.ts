export interface ModulesConfig {
  admin: string[]
  operator: string[]
  /**
   * Módulos que o super admin já conhecia quando salvou a configuração. Um módulo conhecido que não está
   * em `admin` foi desligado de propósito e assim fica; só módulos NOVOS (fora de `known`) nascem ligados.
   * Ausente em configurações antigas, que seguem a regra anterior até o próximo salvamento.
   */
  known?: string[]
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
// invisível para todo mundo. Vale só para módulos que o super admin ainda não
// conhecia (ver `known`): desmarcar um módulo conhecido tem que valer.
const NEW_MODULES_ON_BY_DEFAULT = ['marketing', 'landingpage']

export function parseModulesConfig(raw: string | null | undefined): ModulesConfig {
  if (!raw) return DEFAULT_MODULES_CONFIG
  try {
    const parsed = JSON.parse(raw) as ModulesConfig
    return {
      admin: withNewModules(parsed.admin ?? [], parsed.known),
      operator: parsed.operator ?? [],
    }
  } catch {
    return DEFAULT_MODULES_CONFIG
  }
}

function withNewModules(admin: string[], known: string[] = []): string[] {
  const missing = NEW_MODULES_ON_BY_DEFAULT.filter((key) => !admin.includes(key) && !known.includes(key))
  return missing.length > 0 ? [...admin, ...missing] : admin
}
