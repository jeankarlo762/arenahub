import { cn } from '../../utils/cn'

type Variant = 'green' | 'red' | 'sky' | 'yellow' | 'gray' | 'purple' | 'orange' | 'teal'

// Tons de status da marca (fundo claro do tom + texto escuro do mesmo tom;
// no tema escuro, o contrário) — vêm dos tokens --tone-*, então funcionam
// nos dois temas sem classes dark: espalhadas.
const variants: Record<Variant, string> = {
  green:  'bg-tone-green-bg  text-tone-green-fg',
  red:    'bg-tone-red-bg    text-tone-red-fg',
  sky:    'bg-tone-sky-bg    text-tone-sky-fg',
  yellow: 'bg-tone-amber-bg  text-tone-amber-fg',
  gray:   'bg-tone-gray-bg   text-tone-gray-fg',
  purple: 'bg-tone-purple-bg text-tone-purple-fg',
  orange: 'bg-tone-orange-bg text-tone-orange-fg',
  teal:   'bg-tone-sky-bg    text-tone-sky-fg',
}

const dots: Record<Variant, string> = {
  green:  'bg-tone-green-solid',
  red:    'bg-tone-red-solid',
  sky:    'bg-tone-sky-solid',
  yellow: 'bg-tone-amber-solid',
  gray:   'bg-tone-gray-solid',
  purple: 'bg-tone-purple-solid',
  orange: 'bg-tone-orange-solid',
  teal:   'bg-tone-sky-solid',
}

const STATUS_VARIANTS: Record<string, Variant> = {
  CONFIRMED:   'green',
  CANCELLED:   'red',
  COMPLETED:   'sky',
  NO_SHOW:     'gray',
  PENDING:     'yellow',
  PAID:        'green',
  REFUNDED:    'purple',
  DRAFT:       'gray',
  OPEN:        'sky',
  IN_PROGRESS: 'orange',
  FINISHED:    'green',
  active:      'green',
  inactive:    'gray',
}

// Status "acontecendo agora" ganham o pontinho pulsando.
const LIVE_STATUSES = new Set(['IN_PROGRESS'])

interface BadgeProps {
  label: string
  status?: string
  variant?: Variant
  className?: string
  /** Mostra a bolinha colorida antes do texto. */
  dot?: boolean
}

export function Badge({ label, status, variant, className, dot }: BadgeProps) {
  const resolvedVariant = variant ?? (status ? STATUS_VARIANTS[status] ?? 'gray' : 'gray')
  const live = !!status && LIVE_STATUSES.has(status)
  const showDot = dot ?? live
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold italic',
        variants[resolvedVariant],
        className,
      )}
    >
      {showDot && (
        <span className="relative flex h-1.5 w-1.5">
          {live && <span className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-70', dots[resolvedVariant])} />}
          <span className={cn('relative inline-flex h-1.5 w-1.5 rounded-full', dots[resolvedVariant])} />
        </span>
      )}
      {label}
    </span>
  )
}
