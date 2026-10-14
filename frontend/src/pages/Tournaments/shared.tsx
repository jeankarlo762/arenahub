import type { CSSProperties, ReactNode } from 'react'
import type { Tournament, TournamentStatus, TournamentPlayer } from '../../types/tournament'
import { cn } from '../../utils/cn'

export const MATCH_TYPE_LABELS: Record<string, string> = {
  INDIVIDUAL: 'Individual',
  DOUBLES: 'Duplas',
  TEAM: 'Equipes',
}

// Rótulos em português corrido (sem caixa alta) + o tom de cada status.
export const STATUS_META: Record<TournamentStatus, { label: string; badge: 'gray' | 'sky' | 'orange' | 'green' | 'red'; accent: string }> = {
  DRAFT:       { label: 'Rascunho',           badge: 'gray',   accent: '113 113 122' },
  OPEN:        { label: 'Inscrições abertas', badge: 'sky',    accent: '3 105 161' },
  IN_PROGRESS: { label: 'Em andamento',       badge: 'orange', accent: '184 0 0' },
  FINISHED:    { label: 'Finalizado',         badge: 'green',  accent: '201 154 18' },
  CANCELLED:   { label: 'Cancelado',          badge: 'red',    accent: '113 113 122' },
}

export function participantCount(t: Tournament) {
  return t._count?.teams ?? t.teams?.length ?? 0
}

/**
 * Capa do torneio desenhada como uma quadra vista de cima (linhas de piso)
 * sobre fundo grafite, com uma "luz de refletor" na cor do status.
 * Usada quando o torneio não tem imagem própria e no topo do detalhe.
 */
export function CourtArt({ status, className, children, style }: { status: TournamentStatus; className?: string; children?: ReactNode; style?: CSSProperties }) {
  const accent = STATUS_META[status]?.accent ?? '184 0 0'
  return (
    <div
      className={cn('relative isolate overflow-hidden bg-[#0F1013] text-white', className)}
      style={{ ...style, ['--accent' as string]: accent } as CSSProperties}
    >
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{ background: 'radial-gradient(120% 90% at 85% -10%, rgb(var(--accent) / 0.55) 0%, rgb(var(--accent) / 0) 60%)' }}
      />
      <svg
        aria-hidden
        className="absolute inset-0 -z-10 h-full w-full text-white/[0.09]"
        viewBox="0 0 400 200"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        stroke="currentColor"
      >
        <rect x="30" y="24" width="340" height="152" strokeWidth="2.5" />
        <line x1="200" y1="24" x2="200" y2="176" strokeWidth="4" />
        <line x1="30" y1="48" x2="370" y2="48" strokeWidth="1.6" />
        <line x1="30" y1="152" x2="370" y2="152" strokeWidth="1.6" />
        <line x1="115" y1="48" x2="115" y2="152" strokeWidth="1.6" />
        <line x1="285" y1="48" x2="285" y2="152" strokeWidth="1.6" />
        <line x1="115" y1="100" x2="285" y2="100" strokeWidth="1.6" />
      </svg>
      {children}
    </div>
  )
}

/** Avatar redondo: foto ou inicial. */
export function Avatar({ name, photo, size = 32, className, ring }: { name: string; photo?: string | null; size?: number; className?: string; ring?: boolean }) {
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.38)) }
  if (photo) {
    return <img src={photo} alt={name} style={style} className={cn('shrink-0 rounded-full object-cover', ring && 'ring-2 ring-surface', className)} />
  }
  return (
    <span
      style={style}
      className={cn('grid shrink-0 place-items-center rounded-full bg-primary-soft font-extrabold italic text-primary-soft-fg', ring && 'ring-2 ring-surface', className)}
      aria-hidden
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

/** Fileira de avatares sobrepostos (jogadores de uma dupla/equipe). */
export function AvatarStack({ players, max = 4, size = 26 }: { players: TournamentPlayer[]; max?: number; size?: number }) {
  const shown = players.slice(0, max)
  const rest = players.length - shown.length
  return (
    <span className="flex -space-x-2">
      {shown.map((p, i) => <Avatar key={i} name={p.name} photo={p.photo} size={size} ring />)}
      {rest > 0 && (
        <span style={{ width: size, height: size }} className="grid place-items-center rounded-full bg-surface-hover text-[10px] font-bold text-fg-muted ring-2 ring-surface">
          +{rest}
        </span>
      )}
    </span>
  )
}

/** Barra de vagas preenchidas (anima ao aparecer). */
export function CapacityBar({ filled, total, className }: { filled: number; total: number; className?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((filled / total) * 100)) : 0
  const full = filled >= total && total > 0
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-hover">
        <div
          className={cn('h-full origin-left rounded-full animate-[grow-x_700ms_cubic-bezier(0.22,1,0.36,1)_backwards]', full ? 'bg-tone-green-solid' : 'bg-orange-500')}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="shrink-0 text-xs font-semibold tabular-nums text-fg-muted">
        {filled}/{total}
      </span>
    </div>
  )
}
