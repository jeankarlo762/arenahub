// Espelha backend/src/services/feature-flags.service.ts (FEATURE_FLAG_KEYS).
// Uma flag ausente do backend é tratada como ligada (default true).
export type FeatureFlagKey =
  | 'booking_buffer'
  | 'marketing_promotions'
  | 'marketing_coupons'
  | 'whatsapp_reminder'
  | 'court_specific_bands'
  | 'public_link_addons'
  | 'public_link_pix'

export type FeatureFlags = Record<FeatureFlagKey, boolean>

export interface FeatureFlagDef {
  key: FeatureFlagKey
  label: string
  description: string
}

// Configurações Gerais organizadas por módulo, nesta ordem fixa. Regra do
// produto: toda lógica específica de um cliente vira uma opção liga/desliga
// aqui, dentro do módulo a que pertence — o código continua um só para todas
// as arenas. Módulo sem opção ainda aparece na lista, vazio.
export type SettingsModuleKey =
  | 'general'
  | 'courts'
  | 'schedules'
  | 'orders'
  | 'bar'
  | 'rentals'
  | 'tournaments'
  | 'publicLink'
  | 'marketing'
  | 'financial'

export interface SettingsModule {
  key: SettingsModuleKey
  label: string
  flags: FeatureFlagDef[]
}

export const SETTINGS_MODULES: SettingsModule[] = [
  { key: 'general', label: 'Geral', flags: [] },
  { key: 'courts', label: 'Quadras', flags: [] },
  {
    key: 'schedules',
    label: 'Horários',
    flags: [
      {
        key: 'court_specific_bands',
        label: 'Definir faixas de horário individualmente por quadra',
        description: 'Ligado: cada quadra tem as próprias faixas, intervalos e valores. Desligado: as mesmas faixas valem para todas as quadras.',
      },
      {
        key: 'booking_buffer',
        label: 'Tempo de limpeza entre reservas',
        description: 'Aplica o tempo de limpeza de cada faixa (Horários) entre duas reservas seguidas na mesma quadra.',
      },
    ],
  },
  { key: 'orders', label: 'Comandas', flags: [] },
  { key: 'bar', label: 'Bar', flags: [] },
  { key: 'rentals', label: 'Mensalista', flags: [] },
  { key: 'tournaments', label: 'Torneios', flags: [] },
  {
    key: 'publicLink',
    label: 'Link público',
    flags: [
      {
        key: 'public_link_addons',
        label: 'Exibir adicionais de horários no link público',
        description: 'O cliente pode estender o horário escolhido no intervalo da faixa (ex.: +30 min), pagando o valor proporcional.',
      },
      {
        key: 'public_link_pix',
        label: 'Realizar pagamentos pelo link público',
        description: 'Ao reservar, abre o pagamento via Pix (QR Code e copia e cola do sinal) com 2 minutos para pagar; o horário só fica ocupado quando o cliente clica em "Pagamento realizado". O dinheiro cai direto na chave Pix da arena, sem taxa. Chave, % do sinal e opção de pagar no local em Configurações → Financeiro.',
      },
    ],
  },
  {
    key: 'marketing',
    label: 'Marketing',
    flags: [
      {
        key: 'marketing_promotions',
        label: 'Promoções',
        description: 'Aba de Promoções no módulo de Marketing (descontos, combos e faixas de horário promocionais).',
      },
      {
        key: 'marketing_coupons',
        label: 'Cupons de desconto',
        description: 'Aba de Cupons no módulo de Marketing.',
      },
    ],
  },
  { key: 'financial', label: 'Financeiro', flags: [] },
]

// Espelha DEFAULT_OFF do backend: opções novas que nascem desligadas.
const DEFAULT_OFF: ReadonlySet<FeatureFlagKey> = new Set<FeatureFlagKey>(['court_specific_bands', 'public_link_addons', 'public_link_pix'])

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = Object.fromEntries(
  SETTINGS_MODULES.flatMap((m) => m.flags.map((f) => [f.key, !DEFAULT_OFF.has(f.key)])),
) as FeatureFlags
