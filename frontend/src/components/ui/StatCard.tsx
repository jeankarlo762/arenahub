import { ReactNode } from 'react'
import { cn } from '../../utils/cn'

// Indicador do visual Pulso: rótulo, número grande e linha de apoio.
// `accent`: o indicador principal da tela vai na cor da marca (um só por tela).
interface StatCardProps {
  label: string
  value: ReactNode
  hint?: ReactNode
  /** Tom da linha de apoio: bom (verde), ruim (vermelho) ou neutro. */
  hintTone?: 'up' | 'down'
  accent?: boolean
  loading?: boolean
  className?: string
}

export function StatCard({ label, value, hint, hintTone, accent = false, loading = false, className }: StatCardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border p-4 sm:p-5 min-w-0',
        accent ? 'bg-primary-500 border-primary-500 text-on-brand' : 'bg-surface border-border',
        className,
      )}
    >
      <p className={cn('text-xs', accent ? 'text-on-brand' : 'text-fg-muted')}>{label}</p>
      {loading ? (
        <div className="h-7 w-24 mt-1.5 rounded-lg bg-surface-hover animate-pulse" />
      ) : (
        <p className={cn('text-xl sm:text-2xl font-semibold tracking-tight mt-1 truncate', accent ? 'text-on-brand' : 'text-fg')}>{value}</p>
      )}
      {hint && !loading && (
        <p
          className={cn(
            'text-xs mt-1 truncate',
            accent ? 'text-on-brand' : hintTone === 'up' ? 'text-tone-green-fg' : hintTone === 'down' ? 'text-tone-red-fg' : 'text-fg-muted',
          )}
        >
          {hint}
        </p>
      )}
    </div>
  )
}

/** Linha de indicadores: 2 colunas no celular, 4 no desktop. */
export function StatRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">{children}</div>
}
