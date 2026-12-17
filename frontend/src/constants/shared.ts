// Constantes compartilhadas entre múltiplas seções

export const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export const ROLE_LABELS: Record<string, string> = { ADMIN: 'Administrador', OPERATOR: 'Operador' }

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const METHOD_LABELS: Record<string, string> = {
  CASH: 'Dinheiro',
  CREDIT_CARD: 'Crédito',
  DEBIT_CARD: 'Débito',
  PIX: 'PIX',
  TRANSFER: 'Transferência',
  MIXED: 'Misto',
}

// Primeira e segunda séries seguem as cores da arena (Configurações → Estabelecimento → Aparência).
export const CHART_COLORS = ['rgb(var(--primary))', 'rgb(var(--c2))', '#f59e0b', '#10b981', '#ef4444']
