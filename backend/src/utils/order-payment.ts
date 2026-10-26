// Regras de recebimento da comanda (pagamento parcial, ajuste), puras pra
// testar sem banco. Valores em centavos inteiros pra não acumular erro de
// ponto flutuante (R$ 0,10 + R$ 0,20 ≠ R$ 0,30 em float).

export const toCents = (value: number): number => Math.round(value * 100)
export const fromCents = (cents: number): number => cents / 100

// Quanto falta pagar (nunca negativo).
export function remainingCents(totalCents: number, paidCents: number): number {
  return Math.max(0, totalCents - paidCents)
}

// Forma de pagamento gravada na comanda ao fechar: a única usada, ou MIXED
// quando os recebimentos usaram mais de uma.
export function closingPaymentMethod(methods: string[]): string | null {
  const unique = [...new Set(methods.filter(Boolean))]
  if (unique.length === 0) return null
  return unique.length === 1 ? unique[0] : 'MIXED'
}

// Novo total ao trocar o acréscimo/desconto. Erro (mensagem) quando o total
// ficaria negativo ou abaixo do que já foi recebido.
export function applyAdjustment(
  totalCents: number,
  currentAdjustmentCents: number,
  newAdjustmentCents: number,
  paidCents: number,
): { totalCents: number } | { error: string } {
  const next = totalCents - currentAdjustmentCents + newAdjustmentCents
  if (next < 0) return { error: 'O desconto não pode ser maior que o valor da comanda' }
  if (next < paidCents) return { error: 'O valor final ficaria menor do que o que já foi recebido' }
  return { totalCents: next }
}
