// Espelha backend/src/services/feature-flags.service.ts (FEATURE_FLAG_KEYS).
// Uma flag ausente do backend é tratada como ligada (default true).
export type FeatureFlagKey =
  | 'booking_buffer'
  | 'time_periods'
  | 'marketing_promotions'
  | 'marketing_coupons'
  | 'whatsapp_reminder'

export type FeatureFlags = Record<FeatureFlagKey, boolean>

export interface FeatureFlagGroup {
  module: string
  flags: { key: FeatureFlagKey; label: string; description: string }[]
}

export const FEATURE_FLAG_GROUPS: FeatureFlagGroup[] = [
  {
    module: 'Agendamento',
    flags: [
      {
        key: 'booking_buffer',
        label: 'Intervalo entre reservas',
        description: 'Aplica o intervalo configurado em Estabelecimento entre duas reservas seguidas na mesma quadra.',
      },
      {
        key: 'time_periods',
        label: 'Faixas de horário',
        description: 'Horário mais desejado, valor por período e promoção nas faixas configuradas em Horários.',
      },
    ],
  },
  {
    module: 'Marketing',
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
  {
    module: 'Notificações',
    flags: [
      {
        key: 'whatsapp_reminder',
        label: 'Lembrete de presença (WhatsApp)',
        description: 'Envia lembrete pelo WhatsApp antes do horário agendado, pedindo confirmação de presença.',
      },
    ],
  },
]

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = Object.fromEntries(
  FEATURE_FLAG_GROUPS.flatMap((g) => g.flags.map((f) => [f.key, true])),
) as FeatureFlags
