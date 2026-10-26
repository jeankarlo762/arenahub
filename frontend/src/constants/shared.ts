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

export const CHART_COLORS = ['#B80000', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444']
