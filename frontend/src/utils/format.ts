const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Moeda em real, sempre com centavos: R$ 1.234,56. Aceita número, string do banco ("80.5") ou null.
// Usar SEMPRE esta função para mostrar dinheiro na tela (nada de toFixed nem "R$ " + valor).
export function formatCurrency(value: number | string | null | undefined): string {
  const n = typeof value === 'string' ? Number(value) : value ?? 0
  if (!isFinite(n) || isNaN(n)) return 'R$ 0,00'
  // Intl usa espaço não separável entre "R$" e o número; troca por espaço comum para copiar/colar sem surpresa.
  return BRL.format(n).replace(/\u00a0/g, ' ')
}

// Rótulo curto para eixos de gráfico (R$ 1,2 mil), onde o valor completo não cabe.
export function formatCurrencyAxis(value: number): string {
  if (Math.abs(value) >= 1000) {
    return `R$ ${(value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  }
  return formatCurrency(value)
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

// Telefone brasileiro: (48) 99999-9999 ou (48) 3333-4444. Serve como máscara de campo (formata
// enquanto digita) e para exibir telefones salvos em qualquer formato (+55, só dígitos, já formatado).
export function formatPhone(value: string | null | undefined): string {
  let digits = (value ?? '').replace(/\D/g, '')
  // Código do país: 55 + DDD + número (12 ou 13 dígitos). Com até 11 dígitos, "55" é o DDD do RS.
  if (digits.length >= 12 && digits.startsWith('55')) digits = digits.slice(2)
  digits = digits.slice(0, 11)
  if (digits.length <= 2) return digits.length ? `(${digits}` : ''
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

/** Telefone para exibir: formatado quando é um número brasileiro; senão, como veio. */
export function displayPhone(value: string | null | undefined): string {
  if (!value) return ''
  const digits = value.replace(/\D/g, '')
  const national = digits.length >= 12 && digits.startsWith('55') ? digits.slice(2) : digits
  return national.length === 10 || national.length === 11 ? formatPhone(national) : value
}

// CPF: 000.000.000-00 — máscara de campo e exibição.
export function formatCPF(value: string | null | undefined): string {
  const d = (value ?? '').replace(/\D/g, '').slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

// CNPJ: 00.000.000/0000-00 — máscara de campo e exibição.
export function formatCNPJ(value: string | null | undefined): string {
  const d = (value ?? '').replace(/\D/g, '').slice(0, 14)
  if (d.length <= 2) return d
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}

// CPF ou CNPJ no mesmo campo: até 11 dígitos é CPF, acima disso vira CNPJ.
export function formatDocument(value: string | null | undefined): string {
  const d = (value ?? '').replace(/\D/g, '')
  return d.length > 11 ? formatCNPJ(d) : formatCPF(d)
}

// Palavras que ficam minúsculas no meio do nome: "Maria da Silva", "João dos Santos e Souza".
const NAME_PARTICLES = new Set(['da', 'das', 'de', 'di', 'do', 'dos', 'du', 'e'])

/**
 * Nome de pessoa com a primeira letra de cada palavra maiúscula: "JOÃO DA SILVA" e "joão da silva"
 * viram "João da Silva". Também trata hífen e apóstrofo: "ana-maria d'ávila" → "Ana-Maria D'Ávila".
 * `surname`: campo só de sobrenome ("de Oliveira"), em que a partícula do começo fica minúscula.
 * O backend aplica a mesma regra ao salvar (shared/lib/person-name.ts).
 */
export function formatPersonName(value: string | null | undefined, opts: { surname?: boolean } = {}): string {
  const words = (value ?? '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean)
  return words
    .map((word, i) => {
      const lower = word.toLocaleLowerCase('pt-BR')
      if ((i > 0 || opts.surname) && NAME_PARTICLES.has(lower)) return lower
      return lower.replace(/(^|[-'’])(\p{L})/gu, (_m, sep: string, letter: string) => sep + letter.toLocaleUpperCase('pt-BR'))
    })
    .join(' ')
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
