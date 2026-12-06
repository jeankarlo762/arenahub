import { QrCode, Store } from 'lucide-react'
import type { PublicPaymentSettings } from '../../api/public.api'
import { formatCurrency } from '../../utils/format'

interface Props {
  payment: PublicPaymentSettings
  /** Valor total da reserva (já com cupom). */
  total: number
  payAtVenue: boolean
  onChange: (payAtVenue: boolean) => void
}

/** Valor cobrado agora no Pix: a porcentagem da arena sobre o total, em centavos exatos. */
export function depositAmount(total: number, percent: number): number {
  return Math.round(total * percent) / 100
}

// Cobrança na reserva pelo link público. Se a arena permite, o cliente escolhe pagar agora (Pix do sinal)
// ou no local; senão, só avisa quanto vai pagar no Pix para garantir o horário.
export function PaymentChoice({ payment, total, payAtVenue, onChange }: Props) {
  const deposit = depositAmount(total, payment.depositPercent)
  const isFull = payment.depositPercent >= 100
  const nowLabel = isFull ? 'Valor total via Pix' : `Sinal de ${payment.depositPercent}% via Pix`

  if (!payment.allowPayAtVenue) {
    return (
      <div className="rounded-xl px-4 py-3 flex items-start gap-3" style={{ border: '1px solid rgb(var(--border))', background: 'rgb(var(--surface))' }}>
        <QrCode size={18} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
        <div className="text-sm" style={{ color: 'rgb(var(--fg))' }}>
          <p className="font-semibold">{nowLabel}: {formatCurrency(deposit)}</p>
          <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fg-muted))' }}>
            {isFull
              ? 'Ao clicar em “Reservar horário”, abre o Pix: você tem 2 minutos para pagar e garantir o horário.'
              : `Ao clicar em “Reservar horário”, abre o Pix do sinal: você tem 2 minutos para pagar e garantir o horário. O restante (${formatCurrency(total - deposit)}) é pago no local.`}
          </p>
        </div>
      </div>
    )
  }

  const option = (selected: boolean) => ({
    border: selected ? '2px solid var(--accent)' : '1px solid rgb(var(--border))',
    background: 'rgb(var(--surface))',
  })

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-semibold mb-2" style={{ color: 'rgb(var(--fg))' }}>Como você quer pagar?</legend>
      <label className="rounded-xl px-4 py-3 flex items-start gap-3 cursor-pointer" style={option(!payAtVenue)}>
        <input type="radio" name="pb-payment" checked={!payAtVenue} onChange={() => onChange(false)} className="mt-1 accent-[color:var(--accent)]" />
        <span className="text-sm" style={{ color: 'rgb(var(--fg))' }}>
          <span className="font-semibold flex items-center gap-1.5"><QrCode size={15} /> Pagar agora · {formatCurrency(deposit)}</span>
          <span className="block text-xs mt-0.5" style={{ color: 'rgb(var(--fg-muted))' }}>
            {isFull ? 'Valor total via Pix, já garante o horário.' : `${nowLabel}; o restante (${formatCurrency(total - deposit)}) no local.`}
          </span>
        </span>
      </label>
      <label className="rounded-xl px-4 py-3 flex items-start gap-3 cursor-pointer" style={option(payAtVenue)}>
        <input type="radio" name="pb-payment" checked={payAtVenue} onChange={() => onChange(true)} className="mt-1 accent-[color:var(--accent)]" />
        <span className="text-sm" style={{ color: 'rgb(var(--fg))' }}>
          <span className="font-semibold flex items-center gap-1.5"><Store size={15} /> Pagar no local</span>
          <span className="block text-xs mt-0.5" style={{ color: 'rgb(var(--fg-muted))' }}>Você paga {formatCurrency(total)} na arena, no dia.</span>
        </span>
      </label>
    </fieldset>
  )
}
