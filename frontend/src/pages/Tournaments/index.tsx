import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus, Trophy, Search, Crown, Users, ChevronDown, Pencil, Trash2, UserPlus,
  CalendarDays, MapPin, Gift, ArrowRight, Network, Medal,
} from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Select'
import { EmptyState } from '../../components/ui/EmptyState'
import { Tabs } from '../../components/ui/Tabs'
import { CardGridSkeleton, ListSkeleton } from '../../components/ui/Skeleton'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { TournamentForm } from './TournamentForm'
import { PlayerForm } from './PlayerForm'
import type { Tournament, TournamentStatus } from '../../types/tournament'
import { parsePlayers } from '../../types/tournament'
import * as tournamentsApi from '../../api/tournaments.api'
import * as playersApi from '../../api/players.api'
import type { Player } from '../../api/players.api'
import { formatDate } from '../../utils/date'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { cn } from '../../utils/cn'
import { MATCH_TYPE_LABELS, STATUS_META, CourtArt, AvatarStack, CapacityBar, Avatar, participantCount } from './shared'
import toast from 'react-hot-toast'

type StatusFilter = 'all' | TournamentStatus

// Ordem de exibição: o que está acontecendo primeiro, depois o que vem aí.
const STATUS_ORDER: Record<TournamentStatus, number> = { IN_PROGRESS: 0, OPEN: 1, DRAFT: 2, FINISHED: 3, CANCELLED: 4 }

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'IN_PROGRESS', label: 'Em andamento' },
  { value: 'OPEN', label: 'Inscrições abertas' },
  { value: 'DRAFT', label: 'Rascunhos' },
  { value: 'FINISHED', label: 'Finalizados' },
]

function normalize(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export default function TournamentsPage() {
  const [tab, setTab] = useState<'list' | 'players'>('list')
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const navigate = useNavigate()

  // Primeira carga mostra o esqueleto; as seguintes (foco na aba, a cada
  // minuto, depois de criar) atualizam por baixo, sem piscar a tela.
  const load = useCallback(async () => {
    try {
      const data = await tournamentsApi.listTournaments()
      setTournaments(data)
    } catch {
      /* mantém o que já está na tela */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])
  useLiveRefresh(load, { interval: 60_000, enabled: tab === 'list' && !formOpen })

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: tournaments.length }
    for (const t of tournaments) c[t.status] = (c[t.status] ?? 0) + 1
    return c
  }, [tournaments])

  const filtered = useMemo(() => {
    const q = normalize(search.trim())
    return tournaments
      .filter((t) => statusFilter === 'all' || t.status === statusFilter)
      .filter((t) => !q || normalize(t.name).includes(q) || normalize(t.sport).includes(q))
      .sort((a, b) =>
        (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9)
        || new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
  }, [tournaments, search, statusFilter])

  // Destaque no topo: o torneio rolando agora (quando não há busca/filtro).
  const live = !search.trim() && statusFilter === 'all' ? filtered.find((t) => t.status === 'IN_PROGRESS') : undefined
  const rest = live ? filtered.filter((t) => t.id !== live.id) : filtered

  return (
    <Layout title="Torneios">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'list', label: <><Trophy size={15} /> Torneios</>, count: loading ? undefined : tournaments.length },
              { value: 'players', label: <><Medal size={15} /> Ranking</> },
            ]}
          />
          {tab === 'list' && (
            <Button onClick={() => setFormOpen(true)}>
              <Plus size={16} /> Novo torneio
            </Button>
          )}
        </div>

        {tab === 'list' && (
          <>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-muted" />
                <input
                  type="search"
                  placeholder="Buscar por nome ou esporte"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface py-2.5 pl-10 pr-3 text-base text-fg shadow-card outline-none transition-[border-color,box-shadow] placeholder:text-fg-muted/60 focus:border-orange-500 focus:ring-4 focus:ring-orange-500/15 sm:text-sm"
                />
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:pb-0" role="group" aria-label="Filtrar por situação">
                {STATUS_FILTERS.map((f) => {
                  const active = statusFilter === f.value
                  const n = counts[f.value] ?? 0
                  if (f.value !== 'all' && n === 0 && !active) return null
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setStatusFilter(f.value)}
                      aria-pressed={active}
                      className={cn(
                        'btn-press flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold italic transition-colors',
                        active
                          ? 'border-fg bg-fg text-background'
                          : 'border-border bg-surface text-fg-muted hover:border-fg-muted/40 hover:text-fg',
                      )}
                    >
                      {f.label}
                      {!loading && <span className={cn('tabular-nums not-italic', active ? 'opacity-70' : 'opacity-60')}>{n}</span>}
                    </button>
                  )
                })}
              </div>
            </div>

            {loading ? (
              <CardGridSkeleton count={6} />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={<Trophy />}
                title={search || statusFilter !== 'all' ? 'Nenhum torneio encontrado' : 'Nenhum torneio ainda'}
                description={search || statusFilter !== 'all'
                  ? 'Tente outro nome ou limpe o filtro.'
                  : 'Crie o primeiro torneio da arena: inscrições, sorteio das duplas e chaveamento ficam todos aqui.'}
                action={!search && statusFilter === 'all' ? { label: 'Criar torneio', onClick: () => setFormOpen(true) } : undefined}
              />
            ) : (
              <>
                {live && <LiveTournamentCard t={live} onOpen={() => navigate(`/tournaments/${live.id}`)} />}
                {rest.length > 0 && (
                  <div key={`${statusFilter}-${search}`} className="stagger grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {rest.map((t) => (
                      <TournamentCard key={t.id} t={t} onOpen={() => navigate(`/tournaments/${t.id}`)} />
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {tab === 'players' && <PlayersTab />}
      </div>

      <TournamentForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={load}
      />
    </Layout>
  )
}

// ─── Cards ───────────────────────────────────────────────────────────────────

function MetaLine({ icon: Icon, children }: { icon: typeof CalendarDays; children: React.ReactNode }) {
  return (
    <p className="flex min-w-0 items-center gap-2 text-sm text-fg-muted">
      <Icon size={15} className="shrink-0 opacity-70" />
      <span className="truncate">{children}</span>
    </p>
  )
}

function dateRange(t: Tournament) {
  const a = formatDate(t.startDate)
  const b = formatDate(t.endDate)
  return a === b ? a : `${a} a ${b}`
}

function TournamentCard({ t, onOpen }: { t: Tournament; onOpen: () => void }) {
  const meta = STATUS_META[t.status]
  const count = participantCount(t)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="card-hover group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface text-left not-italic shadow-card hover:border-fg-muted/25"
    >
      {t.imageUrl ? (
        <div className="relative h-36 shrink-0 overflow-hidden bg-surface-hover">
          <img src={t.imageUrl} alt="" className="h-full w-full object-contain transition-transform duration-500 ease-out group-hover:scale-[1.04]" />
        </div>
      ) : (
        <CourtArt status={t.status} className="flex h-36 shrink-0 items-end p-4">
          <span className="text-[13px] font-semibold italic text-white/75">{t.sport}</span>
        </CourtArt>
      )}

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-2 text-[17px] font-extrabold italic leading-snug tracking-tight text-fg">{t.name}</h3>
          <Badge label={meta.label} variant={meta.badge} dot={t.status === 'IN_PROGRESS'} status={t.status} />
        </div>
        <div className="flex flex-col gap-1.5">
          <MetaLine icon={CalendarDays}>{dateRange(t)}</MetaLine>
          <MetaLine icon={Users}>{t.sport} · {MATCH_TYPE_LABELS[t.matchType] ?? 'Equipes'}</MetaLine>
          {t.prizeInfo && <MetaLine icon={Gift}>{t.prizeInfo}</MetaLine>}
        </div>

        <div className="mt-auto pt-1">
          {t.champion ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-gold-400/40 bg-gold-100/70 px-3 py-2 dark:bg-gold-400/10">
              <Crown size={16} className="shrink-0 text-gold-500" />
              <span className="min-w-0 truncate text-sm font-extrabold italic text-gold-700 dark:text-gold-300">{t.champion}</span>
            </div>
          ) : (
            <CapacityBar filled={count} total={t.maxTeams} />
          )}
        </div>
      </div>
    </button>
  )
}

// Cartão largo do torneio que está acontecendo agora.
function LiveTournamentCard({ t, onOpen }: { t: Tournament; onOpen: () => void }) {
  const players = (t.teams ?? []).flatMap((team) => parsePlayers(team.players))
  const count = participantCount(t)
  return (
    <CourtArt status="IN_PROGRESS" className="rounded-2xl shadow-lift">
      <div className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold italic text-white backdrop-blur">
            <span className="live-dot !bg-[#FF3B30]" /> Acontecendo agora
          </span>
          <div>
            <h2 className="text-2xl font-black italic leading-tight tracking-tight sm:text-[2rem]">{t.name}</h2>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/70">
              <span className="flex items-center gap-1.5"><CalendarDays size={15} /> {dateRange(t)}</span>
              <span className="flex items-center gap-1.5"><Users size={15} /> {count} {t.matchType === 'DOUBLES' ? 'duplas' : t.matchType === 'INDIVIDUAL' ? 'participantes' : 'equipes'}</span>
              {t.court && <span className="flex items-center gap-1.5"><MapPin size={15} /> {t.court.name}</span>}
              {t.prizeInfo && <span className="flex items-center gap-1.5"><Gift size={15} /> {t.prizeInfo}</span>}
            </p>
          </div>
          {players.length > 0 && <AvatarStack players={players} max={8} size={30} />}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.open(`/tournaments/${t.id}/bracket?readonly=1`, '_blank', 'width=1400,height=900')}
            className="btn-press inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-sm font-semibold italic text-white backdrop-blur transition-colors hover:bg-white/15"
          >
            <Network size={16} /> Telão do chaveamento
          </button>
          <button
            type="button"
            onClick={onOpen}
            className="btn-press group inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold italic text-[#0F1013] transition-colors hover:bg-white/90"
          >
            Abrir torneio <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
    </CourtArt>
  )
}

const MATCH_TYPE_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: 'Todos os tipos' },
  { value: 'INDIVIDUAL', label: 'Individual' },
  { value: 'DOUBLES', label: 'Duplas' },
  { value: 'TEAM', label: 'Equipes' },
]

function PlayersTab() {
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [sportFilter, setSportFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Player | null>(null)
  const [removing, setRemoving] = useState<Player | null>(null)

  const load = useCallback(() => {
    playersApi.listPlayers()
      .then(setPlayers)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  async function handleDelete() {
    if (!removing) return
    try {
      await playersApi.deletePlayer(removing.id)
      toast.success('Jogador removido')
      setRemoving(null)
      load()
    } catch {
      toast.error('Erro ao remover')
    }
  }

  const sports = Array.from(
    new Set(players.flatMap((p) => p.tournaments.map((t) => t.sport)).filter(Boolean)),
  ).sort()

  // Posição no ranking geral (não muda quando filtra).
  const ranked = useMemo(() => [...players].sort((a, b) => b.points - a.points), [players])
  const rankOf = useMemo(() => new Map(ranked.map((p, i) => [p.id, i + 1])), [ranked])

  const filtered = ranked.filter((p) => {
    if (search.trim() && !normalize(p.name).includes(normalize(search.trim()))) return false
    if (typeFilter !== 'all' && !p.tournaments.some((t) => t.matchType === typeFilter)) return false
    if (sportFilter !== 'all' && !p.tournaments.some((t) => t.sport === sportFilter)) return false
    return true
  })
  const isFiltering = !!search.trim() || typeFilter !== 'all' || sportFilter !== 'all'
  const podium = !isFiltering ? ranked.filter((p) => p.points > 0).slice(0, 3) : []
  const list = podium.length === 3 ? filtered.filter((p) => !podium.includes(p)) : filtered
  const maxPoints = ranked[0]?.points || 1

  function openEdit(player: Player) { setEditing(player); setFormOpen(true) }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-fg-muted">
          Pontos somados dos torneios finalizados. A posição é calculada sozinha.
        </p>
        <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
          <UserPlus size={16} /> Novo jogador
        </Button>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-muted" />
          <input
            type="search"
            placeholder="Buscar jogador"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-border bg-surface py-2.5 pl-10 pr-3 text-base text-fg shadow-card outline-none transition-[border-color,box-shadow] placeholder:text-fg-muted/60 focus:border-orange-500 focus:ring-4 focus:ring-orange-500/15 sm:text-sm"
          />
        </div>
        <div className="flex gap-3">
          <Select label="Tipo" options={MATCH_TYPE_FILTERS} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-40" />
          <Select
            label="Modalidade"
            options={[{ value: 'all', label: 'Todas' }, ...sports.map((sp) => ({ value: sp, label: sp }))]}
            value={sportFilter}
            onChange={(e) => setSportFilter(e.target.value)}
            className="w-44"
          />
        </div>
      </div>

      {loading ? (
        <ListSkeleton rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={isFiltering ? 'Nenhum jogador encontrado' : 'Nenhum jogador cadastrado'}
          description={!isFiltering ? 'Cadastre os jogadores para acompanhar o ranking e a pontuação de cada um.' : 'Tente outro nome ou limpe os filtros.'}
          action={!isFiltering ? { label: 'Cadastrar jogador', onClick: () => { setEditing(null); setFormOpen(true) } } : undefined}
        />
      ) : (
        <>
          {podium.length === 3 && <Podium players={podium} />}
          <div className="stagger flex flex-col gap-2">
            {list.map((player) => {
              const rank = rankOf.get(player.id) ?? 0
              const isExpanded = expanded === player.id
              return (
                <div key={player.id} className="overflow-hidden rounded-xl border border-border bg-surface shadow-card transition-shadow hover:shadow-lift">
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-4 py-3 text-left not-italic sm:gap-4 sm:px-5"
                    onClick={() => setExpanded(isExpanded ? null : player.id)}
                    aria-expanded={isExpanded}
                  >
                    <span className={cn('w-8 shrink-0 text-center text-sm font-black italic tabular-nums', rank <= 3 && player.points > 0 ? 'text-orange-500' : 'text-fg-muted')}>
                      {rank}º
                    </span>
                    <Avatar name={player.name} photo={player.photo} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-bold text-fg">{player.name}</p>
                        {!player.registered && (
                          <span className="hidden shrink-0 rounded-full bg-surface-hover px-2 py-0.5 text-[10px] font-semibold text-fg-muted sm:inline">sem cadastro</span>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-center gap-3">
                        <div className="h-1 max-w-[220px] flex-1 overflow-hidden rounded-full bg-surface-hover">
                          <div className="h-full origin-left rounded-full bg-orange-500/80 animate-[grow-x_700ms_cubic-bezier(0.22,1,0.36,1)_backwards]" style={{ width: `${Math.round((player.points / maxPoints) * 100)}%` }} />
                        </div>
                        <span className="shrink-0 text-xs text-fg-muted">
                          {player.age != null ? `${player.age} anos · ` : ''}{player.tournamentCount} torneio{player.tournamentCount !== 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 text-right">
                      <span className="block text-lg font-black italic leading-none tabular-nums text-fg">{player.points}</span>
                      <span className="text-[11px] font-semibold text-fg-muted">pontos</span>
                    </span>
                    <ChevronDown size={16} className={cn('shrink-0 text-fg-muted transition-transform duration-300', isExpanded && 'rotate-180')} />
                  </button>

                  {isExpanded && (
                    <div className="anim-fade-up border-t border-divider px-4 pb-4 pt-3 sm:px-5">
                      {player.registered && (
                        <div className="mb-3 flex gap-2">
                          <Button variant="secondary" size="sm" onClick={() => openEdit(player)}><Pencil size={13} /> Editar</Button>
                          <Button variant="ghost" size="sm" onClick={() => setRemoving(player)} className="hover:text-tone-red-fg"><Trash2 size={13} /> Remover</Button>
                        </div>
                      )}
                      <p className="mb-2 text-xs font-bold italic text-fg-muted">Histórico em torneios</p>
                      {player.tournaments.length === 0 ? (
                        <p className="text-sm text-fg-muted">Ainda não jogou nenhum torneio finalizado.</p>
                      ) : (
                        <ul className="divide-y divide-divider">
                          {player.tournaments.map((entry, i) => (
                            <li key={i} className="flex items-center justify-between gap-3 py-2">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-fg">{entry.tournamentName}</p>
                                <p className="text-xs text-fg-muted">{formatDate(entry.date)} · {entry.sport}</p>
                              </div>
                              <div className="flex shrink-0 items-center gap-3 text-sm">
                                <span className="text-fg-muted">{entry.position ? `${entry.position}º lugar` : 'Sem posição'}</span>
                                <span className={cn('font-bold tabular-nums', entry.points > 0 ? 'text-orange-500' : 'text-fg-muted')}>+{entry.points}</span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}

      <PlayerForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={load}
        player={editing}
      />

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={handleDelete}
        title="Remover jogador"
        message={`Remover ${removing?.name}? O histórico dele nos torneios continua salvo.`}
        confirmLabel="Remover"
      />
    </div>
  )
}

// Pódio dos 3 primeiros do ranking (2º, 1º, 3º — o campeão no meio e mais alto).
function Podium({ players }: { players: Player[] }) {
  const order = [players[1], players[0], players[2]]
  const style = [
    { place: 2, h: 'h-20', medal: 'from-zinc-300 to-zinc-500', ring: 'ring-zinc-300' },
    { place: 1, h: 'h-28', medal: 'from-gold-300 to-gold-500', ring: 'ring-gold-400' },
    { place: 3, h: 'h-14', medal: 'from-amber-500 to-amber-800', ring: 'ring-amber-500' },
  ]
  return (
    <div className="mx-auto grid w-full max-w-2xl grid-cols-3 items-end gap-3 pt-6 sm:gap-5" aria-label="Pódio do ranking">
      {order.map((p, i) => (
        <div key={p.id} className="flex flex-col items-center gap-2 text-center" style={{ animation: `fade-up 520ms cubic-bezier(0.22,1,0.36,1) ${[120, 0, 220][i]}ms backwards` }}>
          <div className="relative">
            <Avatar name={p.name} photo={p.photo} size={i === 1 ? 72 : 56} className={cn('ring-4', style[i].ring)} />
            {i === 1 && <Crown size={22} className="absolute -top-5 left-1/2 -translate-x-1/2 text-gold-400 drop-shadow" />}
          </div>
          <div className="min-w-0 max-w-full">
            <p className="truncate text-sm font-extrabold italic text-fg">{p.name}</p>
            <p className="text-xs font-semibold tabular-nums text-fg-muted">{p.points} pontos</p>
          </div>
          <div className={cn('relative flex w-full items-start justify-center rounded-t-xl bg-gradient-to-b pt-2 text-2xl font-black italic text-white shadow-lift', style[i].h, style[i].medal)}>
            {style[i].place}º
          </div>
        </div>
      ))}
    </div>
  )
}
