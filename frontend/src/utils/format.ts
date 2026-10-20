export function formatCurrency(value: number): string {
  if (!isFinite(value) || isNaN(value)) return 'R$ 0,00'
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

// Duração de um horário reservado (ex.: "1h", "1h30min", "30min") — usado
// nas telas de agendamento (link público e painel de Quadras) quando o
// intervalo de exibição dos horários é menor que a duração de cada reserva.
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}min`
  if (m === 0) return `${h}h`
  return `${h}h${m}min`
}

// Prazo de login temporário — usado no aviso mostrado ao próprio usuário
// logado numa arena temporária.
export function formatExpiryLabel(iso: string): string {
  const diffMs = new Date(iso).getTime() - Date.now()
  const past = diffMs <= 0
  const abs = Math.abs(diffMs)
  const diffMin = Math.round(abs / 60000)
  const unit = diffMin < 60
    ? `${diffMin} min`
    : diffMin < 60 * 24
      ? `${Math.round(diffMin / 60)}h`
      : `${Math.round(diffMin / (60 * 24))}d`
  return past ? `expirado há ${unit}` : `expira em ${unit}`
}

export function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits.length ? `(${digits}` : ''
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

// Máscara de moeda (R$) para inputs controlados — digita-se só números,
// os dois últimos dígitos viram centavos.
export function formatBRLInput(value: number | string | undefined | null): string {
  const n = Number(value ?? 0)
  return (isNaN(n) ? 0 : n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
export function parseBRLInput(str: string): number {
  const digits = str.replace(/\D/g, '')
  return digits ? Number(digits) / 100 : 0
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Dinheiro',
  CREDIT_CARD: 'Cartão de Crédito',
  DEBIT_CARD: 'Cartão de Débito',
  PIX: 'PIX',
  TRANSFER: 'Transferência',
}

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  CONFIRMED: 'Confirmado',
  CANCELLED: 'Cancelado',
  COMPLETED: 'Concluído',
  NO_SHOW: 'Não Compareceu',
}

export const TOURNAMENT_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Rascunho',
  OPEN: 'Aberto',
  IN_PROGRESS: 'Em Andamento',
  FINISHED: 'Finalizado',
  CANCELLED: 'Cancelado',
}
