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

// Prazo de login temporário — usado tanto na listagem/edição de tenants
// (SuperAdmin) quanto na listagem de usuários e no aviso mostrado ao próprio
// usuário logado numa arena temporária.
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

// CPF (11 dígitos) ou CNPJ (14 dígitos) — máscara progressiva conforme digita.
export function formatCPFCNPJ(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 14)
  if (digits.length <= 11) {
    let out = digits.slice(0, 3)
    if (digits.length > 3) out += '.' + digits.slice(3, 6)
    if (digits.length > 6) out += '.' + digits.slice(6, 9)
    if (digits.length > 9) out += '-' + digits.slice(9, 11)
    return out
  }
  let out = digits.slice(0, 2)
  if (digits.length > 2) out += '.' + digits.slice(2, 5)
  if (digits.length > 5) out += '.' + digits.slice(5, 8)
  if (digits.length > 8) out += '/' + digits.slice(8, 12)
  if (digits.length > 12) out += '-' + digits.slice(12, 14)
  return out
}

export function isValidCPF(value: string): boolean {
  const d = value.replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const calc = (len: number) => {
    let sum = 0
    for (let i = 0; i < len; i++) sum += parseInt(d[i]) * (len + 1 - i)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }
  return calc(9) === parseInt(d[9]) && calc(10) === parseInt(d[10])
}

export function isValidCNPJ(value: string): boolean {
  const d = value.replace(/\D/g, '')
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false
  const calcDigit = (base: string) => {
    const weights = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const sum = base.split('').reduce((acc, ch, i) => acc + parseInt(ch) * weights[i], 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  const d1 = calcDigit(d.slice(0, 12))
  const d2 = calcDigit(d.slice(0, 12) + d1)
  return d1 === parseInt(d[12]) && d2 === parseInt(d[13])
}

export function isValidCPFOrCNPJ(value: string): boolean {
  const digits = value.replace(/\D/g, '')
  if (digits.length === 11) return isValidCPF(digits)
  if (digits.length === 14) return isValidCNPJ(digits)
  return false
}

// CEP (00000-000).
export function formatCEP(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  return digits.length <= 5 ? digits : `${digits.slice(0, 5)}-${digits.slice(5)}`
}

export interface ViaCepResult {
  logradouro: string
  bairro: string
  localidade: string
  uf: string
  erro?: boolean
}

// Busca endereço pelo CEP (ViaCEP — API pública, sem autenticação).
export async function fetchAddressByCEP(cep: string): Promise<ViaCepResult | null> {
  const digits = cep.replace(/\D/g, '')
  if (digits.length !== 8) return null
  try {
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`)
    const data = await res.json() as ViaCepResult
    if (data.erro) return null
    return data
  } catch {
    return null
  }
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
