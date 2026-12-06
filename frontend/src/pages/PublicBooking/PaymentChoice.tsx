import type { PublicPaymentSettings } from '../../api/public.api'
import { formatCurrency } from '../../utils/format'

/** Valor cobrado agora no Pix: a porcentagem da arena sobre o total, em centavos exatos. */
export function depositAmount(total: number, percent: number): number {
  return Math.round(total * percent) / 100
}

interface Props {
  payment: PublicPaymentSettings
  /** Valor total da reserva (já com cupom). */
  total: number
}

// Logo abaixo do Total: quanto o cliente paga no Pix para reservar (a % definida pela arena em
// Configurações → Financeiro) e quanto fica para pagar no local.
export function DepositSummary({ payment, total }: Props) {
  const deposit = depositAmount(total, payment.depositPercent)
  const isFull = payment.depositPercent >= 100

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-end justify-between gap-3">
        <span className="text-base font-semibold pb-0.5" style={{ color: 'rgb(var(--fg))' }}>
          Valor da reserva{isFull ? '' : ` (${payment.depositPercent}%)`}
        </span>
        <span className="text-2xl font-black leading-none tabular-nums" style={{ color: 'rgb(var(--fg))' }}>
          {formatCurrency(deposit)}
        </span>
      </div>
      <p className="text-xs" style={{ color: 'rgb(var(--fg-muted))' }}>
        {isFull
          ? 'Pago agora via Pix para garantir o horário.'
          : `Pago agora via Pix para garantir o horário. O restante (${formatCurrency(total - deposit)}) é pago no local.`}
      </p>
    </div>
  )
}
