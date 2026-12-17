import { useState } from 'react'
import toast from 'react-hot-toast'
import { Check, Copy } from 'lucide-react'
import type { PixCharge } from '../../api/public.api'
import { formatCurrency } from '../../utils/format'

// Pix da reserva no fim do link público: QR Code e copia e cola com o valor já preenchido. O dinheiro
// vai direto para a chave Pix da arena (o nome dela aparece no app do banco antes de confirmar).
export function PixPaymentCard({ pix }: { pix: PixCharge }) {
  const [copied, setCopied] = useState(false)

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

  return (
    <div
      className="rounded-xl w-full overflow-hidden text-left"
      style={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', boxShadow: 'var(--shadow)' }}
    >
      <div className="p-5 flex flex-col items-center gap-4 text-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'rgb(var(--fg-muted))' }}>
            {pix.percent < 100 ? `Sinal de ${pix.percent}% · pague com Pix` : 'Pague com Pix'}
          </p>
          <p className="text-3xl font-black mt-1" style={{ color: 'rgb(var(--fg))' }}>{formatCurrency(pix.amount)}</p>
          {pix.percent < 100 && (
            <p className="text-xs mt-1" style={{ color: 'rgb(var(--fg-muted))' }}>
              de {formatCurrency(pix.total)} · restante de {formatCurrency(pix.total - pix.amount)} no local
            </p>
          )}
          <p className="text-xs mt-1" style={{ color: 'rgb(var(--fg-muted))' }}>
            Recebedor: <span className="font-semibold">{pix.receiverName}</span>
          </p>
        </div>

        {/* QR Code em fundo branco nos dois temas: leitores de QR falham com fundo escuro. */}
        <img
          src={pix.qrCode}
          alt={`QR Code Pix de ${formatCurrency(pix.amount)}`}
          width={220}
          height={220}
          className="rounded-lg p-2 bg-white"
        />

        <div className="w-full flex flex-col gap-2">
          <p className="text-xs" style={{ color: 'rgb(var(--fg-muted))' }}>
            Ou copie o código e cole em “Pix copia e cola” no app do seu banco:
          </p>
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
            className="h-11 w-full rounded-full text-sm font-semibold text-white flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
            style={{ background: 'var(--accent)' }}
          >
            {copied ? <Check size={17} /> : <Copy size={17} />}
            {copied ? 'Copiado!' : 'Copiar código Pix'}
          </button>
        </div>

        <p className="text-xs" style={{ color: 'rgb(var(--fg-muted))' }}>
          O valor já vem preenchido e o pagamento vai direto para a arena. Depois de pagar, guarde o comprovante.
        </p>
      </div>
    </div>
  )
}
