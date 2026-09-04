// Constantes compartilhadas entre múltiplas seções

export const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export const ROLE_LABELS: Record<string, string> = { ADMIN: 'Administrador', OPERATOR: 'Operador' }

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Mesma regra do backend (backend/src/schemas/marketing.schema.ts) — 3 a 24
// caracteres, só maiúsculas/números/hífen. Mantido em sincronia manualmente
// (front e back não compartilham schema); se a regra mudar num lado, mudar
// no outro também.
export const COUPON_CODE_REGEX = /^[A-Z0-9-]{3,24}$/

// Mesma regra do backend (publicSlugValueSchema, briefing.schema.ts) — só
// minúsculas/números/hífen, 3-40 caracteres.
export const PUBLIC_SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/

export const METHOD_LABELS: Record<string, string> = {
  CASH: 'Dinheiro',
  CREDIT_CARD: 'Crédito',
  DEBIT_CARD: 'Débito',
  PIX: 'PIX',
  TRANSFER: 'Transferência',
}

export const CHART_COLORS = ['#B80000', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444']
