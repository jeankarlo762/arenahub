import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Check, Clock, Copy, RefreshCw, X } from 'lucide-react'
import {
  cancelPixCheckout,
  confirmPixCheckout,
  renewPixCheckout,
  type BatchBookingResponse,
  type PixCheckout,
} from '../../api/public.api'
import { formatCurrency } from '../../utils/format'

interface Props {
  slug: string
  checkout: PixCheckout
  /** Reservas criadas depois do "Pagamento realizado". */
  onConfirmed: (result: BatchBookingResponse) => void
  /** Cliente desistiu: o horário é liberado. */
  onClose: () => void
}

function apiMessage(err: unknown, fallback: string): string {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback
}

const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

// Pagamento do link público: QR Code e copia e cola do Pix com prazo (2 min). O horário fica seguro
// enquanto o prazo corre; expirou, o código some e é preciso gerar outro. A reserva só é criada
// quando o cliente clica em "Pagamento realizado".
export function PixCheckoutModal({ slug, checkout: initial, onConfirmed, onClose }: Props) {
  const [checkout, setCheckout] = useState(initial)
  const [deadline, setDeadline] = useState(() => Date.now() + initial.expiresInSeconds * 1000)
  const [remaining, setRemaining] = useState(initial.expiresInSeconds)
  const [busy, setBusy] = useState<'confirm' | 'renew' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const done = useRef(false)

  useEffect(() => {
    const tick = () => setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))
    tick()
    const timer = setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [deadline])

  const expired = remaining <= 0
  const { pix } = checkout

  async function copy() {
    try {
      await navigator.clipboard.writeText(pix.copyPaste)
      setCopied(true)
      toast.success('Código Pix copiado')
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toast.error('Não foi possível copiar. Selecione o código e copie manualmente.')
    }
  }

  async function renew() {
    setBusy('renew')
    setError(null)
    try {
      const next = await renewPixCheckout(slug, checkout.checkoutId)
      setCheckout(next)
      setDeadline(Date.now() + next.expiresInSeconds * 1000)
    } catch (err) {
      setError(apiMessage(err, 'Não foi possível gerar um novo código. Tente de novo.'))
    } finally {
      setBusy(null)
    }
  }

  async function confirm() {
    setBusy('confirm')
    setError(null)
    try {
      const result = await confirmPixCheckout(slug, checkout.checkoutId)
      done.current = true
      onConfirmed(result)
    } catch (err) {
      setError(apiMessage(err, 'Não foi possível confirmar a reserva. Tente de novo.'))
    } finally {
      setBusy(null)
    }
  }

  function close() {
    if (busy) return
    if (!done.current) void cancelPixCheckout(slug, checkout.checkoutId).catch(() => undefined)
    onClose()
  }

  const muted = { color: 'rgb(var(--fg-muted))' }
  const strong = { color: 'rgb(var(--fg))' }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label="Pagamento via Pix">
      <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.55)' }} onClick={close} />
      <div
        className="relative w-full sm:max-w-md max-h-[95vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl"
        style={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', boxShadow: 'var(--shadow)' }}
      >
        <div className="flex items-center justify-between px-5 pt-4">
          <p className="text-base font-bold" style={strong}>Pagamento via Pix</p>
          <button type="button" onClick={close} aria-label="Cancelar pagamento" className="h-10 w-10 -mr-2 flex items-center justify-center rounded-full hover:opacity-70" style={muted}>
            <X size={20} />
          </button>
        </div>

        <div className="px-5 pb-5 pt-2 flex flex-col items-center gap-4 text-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide" style={muted}>
              {pix.percent < 100 ? `Sinal de ${pix.percent}%` : 'Valor da reserva'}
            </p>
            <p className="text-3xl font-black mt-1" style={strong}>{formatCurrency(pix.amount)}</p>
            {pix.percent < 100 && (
              <p className="text-xs mt-1" style={muted}>
                de {formatCurrency(pix.total)} · restante de {formatCurrency(pix.total - pix.amount)} no local
              </p>
            )}
            <p className="text-xs mt-1" style={muted}>Recebedor: <span className="font-semibold">{pix.receiverName}</span></p>
          </div>

          <div
            className="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold tabular-nums"
            style={expired
              ? { background: 'rgba(220,38,38,0.12)', color: 'rgb(220,38,38)' }
              : { background: 'rgb(var(--background))', color: remaining <= 30 ? 'rgb(220,38,38)' : 'rgb(var(--fg))' }}
            aria-live="polite"
          >
            <Clock size={15} />
            {expired ? 'Código expirado' : `Pague em ${mmss(remaining)}`}
          </div>

          {expired ? (
            <div className="w-full flex flex-col items-center gap-3 py-4">
              <p className="text-sm" style={muted}>
                O prazo para pagar este código acabou. Gere um novo código para continuar com a reserva.
              </p>
              <button
                type="button"
                onClick={renew}
                disabled={busy !== null}
                className="h-12 w-full rounded-full text-base font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60"
                style={{ background: 'var(--accent)', color: 'var(--accent-fg, #fff)' }}
              >
                <RefreshCw size={18} className={busy === 'renew' ? 'animate-spin' : ''} />
                Gerar novo código
              </button>
            </div>
          ) : (
            <>
              {/* QR Code em fundo branco nos dois temas: leitores de QR falham com fundo escuro. */}
              <img src={pix.qrCode} alt={`QR Code Pix de ${formatCurrency(pix.amount)}`} width={220} height={220} className="rounded-lg p-2 bg-white" />
              <div className="w-full flex flex-col gap-2">
                <p className="text-xs" style={muted}>Ou copie o código e cole em “Pix copia e cola” no app do seu banco:</p>
                <textarea
                  readOnly
                  value={pix.copyPaste}
                  rows={3}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full resize-none rounded-lg px-3 py-2 text-xs font-mono break-all"
                  style={{ background: 'rgb(var(--background))', border: '1px solid rgb(var(--border))', color: 'rgb(var(--fg))' }}
                />
                <button
                  type="button"
                  onClick={copy}
                  className="h-11 w-full rounded-full text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-80"
                  style={{ border: '1px solid var(--accent)', color: 'rgb(var(--fg))' }}
                >
                  {copied ? <Check size={17} /> : <Copy size={17} />}
                  {copied ? 'Copiado!' : 'Copiar código Pix'}
                </button>
              </div>
            </>
          )}

          {error && <p className="text-sm text-tone-red-fg">{error}</p>}

          {!expired ? (
            <button
              type="button"
              onClick={confirm}
              disabled={busy !== null}
              className="h-14 w-full rounded-full text-lg font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg, #fff)' }}
            >
              <Check size={20} />
              {busy === 'confirm' ? 'Confirmando…' : 'Pagamento realizado'}
            </button>
          ) : (
            <button type="button" onClick={confirm} disabled={busy !== null} className="text-sm underline underline-offset-4 disabled:opacity-60" style={muted}>
              Já paguei antes de expirar
            </button>
          )}

          <p className="text-xs" style={muted}>
            O horário fica guardado enquanto o código vale. A reserva só é feita quando você clicar em “Pagamento realizado”.
          </p>
        </div>
      </div>
    </div>
  )
}
