import { prisma } from '../shared/config/database'
import { getTenantId } from '../shared/config/tenant-context'

// Chaves conhecidas de feature flags (Configurações Gerais). Uma chave nova
// aqui nasce ligada (default true) pra não desabilitar nada de arenas já
// configuradas — o mesmo princípio do NEW_MODULES_ON_BY_DEFAULT do frontend.
export const FEATURE_FLAG_KEYS = [
  'booking_buffer',       // Agendamento: aplica o intervalo entre reservas (por turno)
  'marketing_promotions', // Marketing: aba de Promoções
  'marketing_coupons',    // Marketing: aba de Cupons
  'whatsapp_reminder',    // Notificações: lembrete de presença via WhatsApp
  'court_specific_bands', // Horários: faixas de horário diferentes em cada quadra
  'public_link_addons',   // Link público: cliente escolhe adicional de horário (+30 min…)
  'public_link_pix',      // Link público: Pix copia e cola + QR Code com o valor, na chave da arena
] as const

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number]
export type FeatureFlags = Record<FeatureFlagKey, boolean>

// Flags que nascem DESLIGADAS — funções novas opcionais, que não mudam nada
// de arenas existentes enquanto ninguém ligar.
const DEFAULT_OFF: ReadonlySet<FeatureFlagKey> = new Set<FeatureFlagKey>(['court_specific_bands', 'public_link_addons', 'public_link_pix'])

// Flags travadas DESLIGADAS em produção, mesmo que a arena tenha salvo `true`.
// Pagamento pelo link público (Pix/Asaas) ainda não foi liberado: o código
// existe, mas fica inacessível até sair daqui.
const LOCKED_OFF: ReadonlySet<FeatureFlagKey> = new Set<FeatureFlagKey>(['public_link_pix'])

function withLocks(flags: FeatureFlags): FeatureFlags {
  for (const key of LOCKED_OFF) flags[key] = false
  return flags
}

function defaults(): FeatureFlags {
  return Object.fromEntries(FEATURE_FLAG_KEYS.map((k) => [k, !DEFAULT_OFF.has(k)])) as FeatureFlags
}

// `tenantIdOverride` permite consultar a flag de um tenant específico fora do
// contexto de request (ex.: link público de agendamento, sem usuário logado).
export async function getFeatureFlags(tenantIdOverride?: string | null): Promise<FeatureFlags> {
  const tenantId = tenantIdOverride ?? getTenantId()
  if (!tenantId) return defaults()
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { featureFlags: true } })
  if (!tenant?.featureFlags) return defaults()
  try {
    const saved = JSON.parse(tenant.featureFlags) as Partial<FeatureFlags>
    return withLocks({ ...defaults(), ...saved })
  } catch {
    return defaults()
  }
}

export async function setFeatureFlags(flags: Partial<FeatureFlags>): Promise<FeatureFlags> {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })
  const current = await getFeatureFlags()
  const merged = withLocks({ ...current, ...flags })
  await prisma.tenant.update({ where: { id: tenantId }, data: { featureFlags: JSON.stringify(merged) } })
  return merged
}
