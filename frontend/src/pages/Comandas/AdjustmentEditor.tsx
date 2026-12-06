import { useState } from 'react'
import { X } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '../../components/ui/Button'
import { formatCurrency } from '../../utils/format'
import { cn } from '../../utils/cn'
import { MoneyInput } from '../../components/ui/MoneyInput'

const QUICK_PERCENTS = [5, 10, 15, 20]

interface Props {
  /** Valor da comanda sem acréscimo/desconto (itens + serviço). */
  base: number
  /** Soma já recebida — o valor final não pode ficar abaixo disso. */
  paid: number
  /** Ajuste atual (+ acréscimo, − desconto). */
  current: number
  busy: boolean
  onApply: (adjustment: number) => void
  onCancel: () => void
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Editor de acréscimo/desconto: tipo, modo (R$ ou %) e prévia do novo total. */
export function AdjustmentEditor({ base, paid, current, busy, onApply, onCancel }: Props) {
  const [sign, setSign] = useState<1 | -1>(current > 0 ? 1 : -1)
  const [mode, setMode] = useState<'value' | 'percent'>('value')
  const [input, setInput] = useState(current !== 0 ? String(Math.abs(current)) : '')

  const typed = Number(input.replace(',', '.'))
  const amount = !input.trim() || isNaN(typed) || typed < 0
    ? 0
    : round2(mode === 'percent' ? (base * typed) / 100 : typed)
  const adjustment = sign * amount
  const newTotal = round2(base + adjustment)

  let error: string | null = null
  if (newTotal < 0) error = 'O desconto não pode ser maior que o valor da comanda'
  else if (newTotal < paid) error = `O valor final ficaria abaixo do já recebido (${formatCurrency(paid)})`

  function apply() {
    if (amount <= 0) { toast.error('Informe o valor do ajuste'); return }
    if (error) { toast.error(error); return }
    onApply(adjustment)
  }

  const seg = (active: boolean) =>
    cn('flex-1 h-8 text-xs font-semibold italic transition-colors', active ? 'bg-fg text-background' : 'text-fg-muted hover:text-fg')

  return (
    <div className="rounded-lg border border-border bg-surface-hover p-3 flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold italic text-fg-muted uppercase tracking-wide">Acréscimo / desconto</span>
        <button onClick={onCancel} className="text-fg-muted hover:text-fg" title="Cancelar"><X size={14} /></button>
      </div>

      <div className="flex rounded-lg border border-border overflow-hidden bg-surface">
        <button onClick={() => setSign(-1)} className={seg(sign === -1)}>Desconto</button>
        <button onClick={() => setSign(1)} className={seg(sign === 1)}>Acréscimo</button>
      </div>

      <div className="flex items-center gap-1.5">
        <div className="flex rounded-lg border border-border overflow-hidden bg-surface shrink-0">
          <button onClick={() => setMode('value')} className={cn(seg(mode === 'value'), 'w-10 flex-none')}>R$</button>
          <button onClick={() => setMode('percent')} className={cn(seg(mode === 'percent'), 'w-10 flex-none')}>%</button>
        </div>
        {mode === 'value' ? (
          <MoneyInput
            bare optional autoFocus
            placeholder="R$ 0,00"
            value={input}
            onValueChange={(v) => setInput(v === null ? '' : String(v))}
            onKeyDown={(e) => { if (e.key === 'Enter') apply() }}
            className="flex-1 min-w-0 h-9 rounded-lg border border-border px-2.5 text-sm bg-surface text-fg outline-none focus:border-orange-500"
          />
        ) : (
          <input
            type="number" min={0} step={0.01} autoFocus
            placeholder="Percentual"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') apply() }}
            className="flex-1 min-w-0 h-9 rounded-lg border border-border px-2.5 text-sm bg-surface text-fg outline-none focus:border-orange-500"
          />
        )}
      </div>

      <div className="flex gap-1.5 flex-wrap">
        {QUICK_PERCENTS.map((p) => (
          <button
            key={p}
            onClick={() => { setMode('percent'); setInput(String(p)) }}
            className="px-2.5 h-7 rounded-full text-xs font-semibold italic bg-surface text-fg-muted hover:text-fg border border-border"
          >
            {p}%
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="text-fg-muted">
          {amount > 0 ? `${sign > 0 ? '+' : '−'} ${formatCurrency(amount)} → novo total` : 'Novo total'}
        </span>
        <span className={cn('font-bold italic text-sm', error ? 'text-tone-red-fg' : 'text-fg')}>{formatCurrency(Math.max(0, newTotal))}</span>
      </div>
      {error && <p className="text-[11px] text-tone-red-fg -mt-1">{error}</p>}

      <div className="flex gap-2">
        <Button size="sm" onClick={apply} loading={busy} disabled={!!error}>Aplicar</Button>
        {current !== 0 && (
          <Button size="sm" variant="secondary" onClick={() => onApply(0)} disabled={busy}>Remover ajuste</Button>
        )}
      </div>
    </div>
  )
}
