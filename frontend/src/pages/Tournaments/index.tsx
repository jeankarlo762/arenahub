import { useState, useEffect, useCallback, useMemo } from 'react'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { useNavigate } from 'react-router-dom'
import {
  Plus, Trophy, Search, Crown, Users, ChevronDown, ChevronUp, Pencil, Trash2, UserPlus,
  CalendarDays, MapPin, Network, Activity, ClipboardList,
} from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/Select'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { TournamentForm } from './TournamentForm'
import { PlayerForm } from './PlayerForm'
import type { Tournament, TournamentStatus } from '../../types/tournament'
import * as tournamentsApi from '../../api/tournaments.api'
import * as playersApi from '../../api/players.api'
import type { Player } from '../../api/players.api'
import { formatDate } from '../../utils/date'
import { cn } from '../../utils/cn'
import toast from 'react-hot-toast'
import {
  MATCH_TYPE_LABELS, STATUS_STYLE, STATUS_STEPS, AVATAR_COLORS, initial, teamCount, countdownLabel,
} from './tournamentUi'

type StatusFilter = 'ALL' | TournamentStatus

function normalize(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export default function TournamentsPage() {
  const [tab, setTab] = useState<'list' | 'players'>('list')
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const navigate = useNavigate()

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const data = await tournamentsApi.listTournaments()
      setTournaments(data)
    } catch (err) {
      if (!silent) throw err
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])
  useLiveRefresh(() => load(true), { interval: 15_000, enabled: !formOpen })

  const countByStatus = useMemo(() => {
    const c: Record<string, number> = {}
    for (const t of tournaments) c[t.status] = (c[t.status] ?? 0) + 1
    return c
  }, [tournaments])

  const filtered = useMemo(() => {
    const q = normalize(search.trim())
    return tournaments.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false
      if (!q) return true
      return normalize(t.name).includes(q) || normalize(t.sport).includes(q)
    })
  }, [tournaments, search, statusFilter])

  const kpis = [
    { label: 'Torneios cadastrados', value: tournaments.length, icon: <Trophy size={20} />, tone: 'bg-primary-soft text-primary-soft-fg' },
    { label: 'Com inscrições abertas', value: countByStatus.OPEN ?? 0, icon: <ClipboardList size={20} />, tone: 'bg-tone-blue-bg text-tone-blue-fg' },
    { label: 'Em andamento', value: countByStatus.IN_PROGRESS ?? 0, icon: <Activity size={20} />, tone: 'bg-tone-amber-bg text-tone-amber-fg' },
    { label: 'Participantes inscritos', value: tournaments.reduce((a, t) => a + teamCount(t), 0), icon: <Users size={20} />, tone: 'bg-tone-green-bg text-tone-green-fg' },
  ]

  const chips: { value: StatusFilter; label: string; count: number }[] = [
    { value: 'ALL', label: 'Todos', count: tournaments.length },
    ...STATUS_STEPS.map((s) => ({ value: s.status as StatusFilter, label: s.label, count: countByStatus[s.status] ?? 0 })),
    ...((countByStatus.CANCELLED ?? 0) > 0
      ? [{ value: 'CANCELLED' as StatusFilter, label: 'Cancelados', count: countByStatus.CANCELLED }]
      : []),
  ]

  return (
    <Layout title="Torneios" subtitle="Inscrições, chaveamento e modo TV">
      <div className="flex flex-col gap-6 max-w-[1400px]">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
              {tab === 'list' ? 'Seus torneios' : 'Jogadores'}
            </h1>
            <p className="mt-1 text-sm text-fg-muted">
              {tab === 'list'
                ? 'Crie, acompanhe inscrições e gerencie o chaveamento em um só lugar.'
                : 'Ranking e pontuação dos jogadores nos torneios encerrados.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div role="tablist" className="inline-flex rounded-xl bg-surface-hover p-1 gap-1">
              {(['list', 'players'] as const).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={cn(
                    'h-9 px-4 rounded-lg text-sm font-semibold transition-colors',
                    tab === t
                      ? 'bg-surface text-fg shadow-card'
                      : 'text-fg-muted hover:text-fg',
                  )}
                >
                  {t === 'list' ? 'Torneios' : 'Jogadores'}
                </button>
              ))}
            </div>
            {tab === 'list' && (
              <Button onClick={() => setFormOpen(true)} className="h-11 rounded-xl px-5 font-bold">
                <Plus size={18} /> Novo torneio
              </Button>
            )}
          </div>
        </div>

        {tab === 'list' && (
          <>
            {/* KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {kpis.map((k) => (
                <div key={k.label} className="bg-surface border border-border rounded-2xl p-4 sm:p-5 flex items-center gap-3 sm:gap-4">
                  <span className={cn('w-11 h-11 rounded-xl flex items-center justify-center shrink-0', k.tone)}>{k.icon}</span>
                  <div className="min-w-0">
                    <p className="text-2xl sm:text-3xl font-bold leading-none text-fg tabular-nums">
                      {loading ? '–' : k.value}
                    </p>
                    <p className="text-xs sm:text-sm text-fg-muted mt-1 truncate">{k.label}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Filtros */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Filtrar por status" className="flex flex-wrap gap-2">
                {chips.map((c) => {
                  const on = statusFilter === c.value
                  return (
                    <button
                      key={c.value}
                      onClick={() => setStatusFilter(c.value)}
                      className={cn(
                        'h-10 pl-4 pr-2 rounded-full text-sm font-semibold inline-flex items-center gap-2 border transition-colors',
                        on
                          ? 'bg-fg border-fg text-surface'
                          : 'bg-surface border-border text-fg hover:border-fg-muted',
                      )}
                    >
                      {c.label}
                      <span className={cn(
                        'min-w-6 h-6 px-1.5 rounded-full text-xs inline-flex items-center justify-center',
                        on ? 'bg-orange-500 text-white' : 'bg-tone-gray-bg text-tone-gray-fg',
                      )}>
                        {c.count}
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="relative w-full sm:w-80">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
                <input
                  type="text"
                  aria-label="Buscar torneio"
                  placeholder="Buscar torneio ou esporte..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-11 pl-10 pr-3 text-sm rounded-xl border border-border bg-surface text-fg focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30 outline-none"
                />
              </div>
            </div>

            {/* Lista */}
            {loading ? (
              <div className="flex justify-center py-16">
                <Spinner size="lg" className="text-orange-500" />
              </div>
            ) : tournaments.length === 0 ? (
              <EmptyState
                icon={<Trophy size={48} />}
                title="Nenhum torneio cadastrado"
                action={{ label: 'Novo torneio', onClick: () => setFormOpen(true) }}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {filtered.map((t) => (
                  <TournamentCard
                    key={t.id}
                    tournament={t}
                    onOpen={() => navigate(`/tournaments/${t.id}`)}
                    onOpenBracket={() => navigate(`/tournaments/${t.id}?tab=bracket`)}
                  />
                ))}
                {filtered.length === 0 && (
                  <p className="md:col-span-2 xl:col-span-3 text-center text-sm text-fg-muted py-10">
                    Nenhum torneio encontrado com esses filtros.
                  </p>
                )}
                <button
                  onClick={() => setFormOpen(true)}
                  className="min-h-[280px] rounded-2xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 text-fg-muted hover:border-primary-500 hover:text-link transition-colors"
                >
                  <span className="w-14 h-14 rounded-full bg-primary-soft text-primary-soft-fg flex items-center justify-center">
                    <Plus size={26} />
                  </span>
                  <span className="font-bold">Criar novo torneio</span>
                  <span className="text-sm">Leva menos de 1 minuto</span>
                </button>
              </div>
            )}
          </>
        )}

        {tab === 'players' && <PlayersTab />}
      </div>

      <TournamentForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={() => load()}
      />
    </Layout>
  )
}

function TournamentCard({
  tournament: t,
  onOpen,
  onOpenBracket,
}: {
  tournament: Tournament
  onOpen: () => void
  onOpenBracket: () => void
}) {
  const st = STATUS_STYLE[t.status] ?? STATUS_STYLE.DRAFT
  const count = teamCount(t)
  const pct = t.maxTeams > 0 ? Math.min(100, Math.round((count / t.maxTeams) * 100)) : 0
  const free = Math.max(0, t.maxTeams - count)
  const unit = t.matchType === 'DOUBLES' ? 'duplas' : t.matchType === 'INDIVIDUAL' ? 'participantes' : 'equipes'
  const teams = t.teams ?? []

  return (
    <article
      onClick={onOpen}
      className="group bg-surface rounded-2xl border border-border shadow-card hover:shadow-lg hover:-translate-y-0.5 hover:border-primary-500/40 transition-all overflow-hidden flex flex-col cursor-pointer"
    >
      {/* Faixa */}
      <div className="relative h-28 overflow-hidden bg-orange-500">
        {t.imageUrl ? (
          <>
            <img src={t.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
            <div className="absolute inset-0 bg-black/45" />
          </>
        ) : (
          <Trophy size={120} strokeWidth={1.2} className="absolute -right-4 -bottom-8 text-white/20 transition-transform group-hover:scale-110" aria-hidden="true" />
        )}
        <div className="relative h-full p-4 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-white truncate">{t.sport}</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white text-xs font-bold text-gray-800 shrink-0">
              <span className={cn('w-2 h-2 rounded-full', st.dot)} />
              {st.label}
            </span>
          </div>
          <span className="text-sm font-semibold text-white">{countdownLabel(t)}</span>
        </div>
      </div>

      {/* Corpo */}
      <div className="p-5 flex flex-col gap-4 flex-1">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-fg truncate">{t.name}</h3>
          <p className="text-sm text-fg-muted truncate">
            {MATCH_TYPE_LABELS[t.matchType] ?? 'Equipes'}
            {t.court ? ` · ${t.court.name}` : ''}
          </p>
        </div>

        <div className="flex flex-col gap-1.5 text-sm text-fg-muted">
          <span className="inline-flex items-center gap-2">
            <CalendarDays size={15} className="text-fg-muted shrink-0" />
            {formatDate(t.startDate)} – {formatDate(t.endDate)}
          </span>
          {t.court?.type && (
            <span className="inline-flex items-center gap-2">
              <MapPin size={15} className="text-fg-muted shrink-0" />
              {t.court.type}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex justify-between text-sm">
            <span className="font-semibold text-fg">{count} / {t.maxTeams} {unit}</span>
            <span className="text-fg-muted">
              {free > 0 ? `${free} ${free === 1 ? 'vaga livre' : 'vagas livres'}` : 'Lotado'}
            </span>
          </div>
          <div className="h-2 rounded-full bg-surface-hover overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all', free === 0 ? 'bg-tone-green-solid' : 'bg-orange-500')}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {t.champion && (
          <div className="flex items-center gap-2 bg-tone-amber-bg border border-tone-amber-solid/30 rounded-xl px-3 py-2">
            <Crown size={15} className="text-tone-amber-solid shrink-0" />
            <span className="text-sm font-bold text-tone-amber-fg truncate">{t.champion}</span>
          </div>
        )}

        <div className="mt-auto pt-1 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center">
            {teams.slice(0, 4).map((tm, i) => (
              <span
                key={tm.id}
                title={tm.name}
                className={cn(
                  'w-8 h-8 rounded-full border-2 border-surface flex items-center justify-center text-xs font-bold text-white',
                  AVATAR_COLORS[i % AVATAR_COLORS.length],
                  i > 0 && '-ml-2.5',
                )}
              >
                {initial(tm.name)}
              </span>
            ))}
            {teams.length > 4 && (
              <span className="-ml-2.5 w-8 h-8 rounded-full border-2 border-surface bg-surface-hover flex items-center justify-center text-[11px] font-bold text-fg">
                +{teams.length - 4}
              </span>
            )}
          </div>
          <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={onOpenBracket}
              className="h-10 px-3 rounded-xl border border-border text-sm font-semibold text-fg hover:bg-surface-hover inline-flex items-center gap-1.5"
            >
              <Network size={15} /> Chaves
            </button>
            <button
              onClick={onOpen}
              className="h-10 px-4 rounded-xl bg-fg text-surface text-sm font-bold hover:opacity-90"
            >
              Gerenciar
            </button>
          </div>
        </div>
      </div>
    </article>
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

  const load = useCallback((silent = false) => {
    if (!silent) setLoading(true)
    return playersApi.listPlayers()
      .then(setPlayers)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])
  useLiveRefresh(() => load(true), { interval: 30_000, enabled: !formOpen && !editing && !removing })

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

  const filtered = players.filter((p) => {
    if (search.trim() && !p.name.toLowerCase().includes(search.toLowerCase())) return false
    if (typeFilter !== 'all' && !p.tournaments.some((t) => t.matchType === typeFilter)) return false
    if (sportFilter !== 'all' && !p.tournaments.some((t) => t.sport === sportFilter)) return false
    return true
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 flex-wrap">
        <p className="text-sm text-fg-muted flex-1">
          Lista de jogadores com ranking e pontuação de torneios encerrados.
        </p>
        <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
          <UserPlus size={16} /> Novo Jogador
        </Button>
      </div>

      <div className="flex items-end gap-3 flex-wrap">
        <Select
          label="Tipo"
          options={MATCH_TYPE_FILTERS}
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="w-44"
        />
        <Select
          label="Modalidade"
          options={[{ value: 'all', label: 'Todas as modalidades' }, ...sports.map((s) => ({ value: s, label: s }))]}
          value={sportFilter}
          onChange={(e) => setSportFilter(e.target.value)}
          className="w-52"
        />
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
        <input
          type="text"
          placeholder="Buscar jogador..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-border bg-surface text-fg focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 outline-none"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner size="lg" className="text-orange-500" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users size={48} />}
          title={search ? 'Nenhum jogador encontrado' : 'Nenhum jogador cadastrado'}
          description={!search ? 'Cadastre jogadores para acompanhar seu ranking e pontuação.' : undefined}
          action={!search ? { label: 'Novo Jogador', onClick: () => { setEditing(null); setFormOpen(true) } } : undefined}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((player, idx) => {
            const isExpanded = expanded === player.id
            const rank = idx + 1
            const medal = rank <= 3 && player.points > 0
            return (
              <div key={player.id} className="bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
                <div
                  className="w-full flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-4 cursor-pointer"
                  onClick={() => setExpanded(isExpanded ? null : player.id)}
                >
                  {/* Rank */}
                  <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                    medal && rank === 1 ? 'bg-tone-amber-bg text-tone-amber-fg' :
                    medal && rank === 2 ? 'bg-surface-hover text-fg-muted' :
                    medal && rank === 3 ? 'bg-primary-soft text-primary-soft-fg' :
                    'bg-surface-hover text-fg-muted'
                  }`}>
                    {medal ? `${rank}º` : `#${rank}`}
                  </div>

                  {/* Avatar */}
                  {player.photo ? (
                    <img src={player.photo} alt={player.name} className="w-9 h-9 sm:w-11 sm:h-11 rounded-full object-cover border-2 border-primary-500/40 shrink-0" />
                  ) : (
                    <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-primary-soft flex items-center justify-center text-sm font-bold text-primary-soft-fg border-2 border-primary-500/40 shrink-0">
                      {player.name.charAt(0).toUpperCase()}
                    </div>
                  )}

                  {/* Name + meta */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-fg truncate">{player.name}</p>
                      {!player.registered && (
                        <span className="text-[10px] bg-surface-hover text-fg-muted px-1.5 py-0.5 rounded-full shrink-0 hidden sm:inline">não cadastrado</span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-fg-muted">
                      {player.age != null ? `${player.age} anos · ` : ''}
                      {player.tournamentCount} torneio{player.tournamentCount !== 1 ? 's' : ''}
                    </p>
                  </div>

                  {/* Points */}
                  <span className={`px-2.5 sm:px-3 py-1 rounded-full text-xs sm:text-sm font-bold shrink-0 ${
                    player.points > 0 ? 'bg-primary-soft text-primary-soft-fg' : 'bg-surface-hover text-fg-muted'
                  }`}>
                    {player.points} pts
                  </span>

                  {/* Actions (desktop only) */}
                  {player.registered && (
                    <div className="hidden sm:flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                      <button
                        onClick={() => { setEditing(player); setFormOpen(true) }}
                        className="p-1.5 text-fg-muted hover:text-orange-500 transition-colors"
                        title="Editar"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => setRemoving(player)}
                        className="p-1.5 text-fg-muted hover:text-tone-red-fg transition-colors"
                        title="Remover"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}

                  <span className="p-1 text-fg-muted shrink-0 pointer-events-none">
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </span>
                </div>

                {isExpanded && (
                  <div className="border-t border-border px-4 sm:px-5 pb-4 pt-3">
                    {/* Mobile actions */}
                    {player.registered && (
                      <div className="sm:hidden flex gap-2 mb-3">
                        <button
                          onClick={() => { setEditing(player); setFormOpen(true) }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-fg-muted border border-border hover:border-primary-500/60 hover:text-orange-500 transition-colors"
                        >
                          <Pencil size={13} /> Editar
                        </button>
                        <button
                          onClick={() => setRemoving(player)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-fg-muted border border-border hover:border-tone-red-solid hover:text-tone-red-fg transition-colors"
                        >
                          <Trash2 size={13} /> Remover
                        </button>
                      </div>
                    )}
                    <p className="text-xs font-semibold text-fg-muted uppercase tracking-wider mb-3">Histórico de torneios</p>
                    {player.tournaments.length === 0 ? (
                      <p className="text-sm text-fg-muted">Ainda não participou de torneios encerrados.</p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {player.tournaments.map((entry, i) => (
                          <div key={i} className="flex items-center justify-between gap-3 py-2 border-b border-border last:border-0">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-fg truncate">{entry.tournamentName}</p>
                              <p className="text-xs text-fg-muted">{formatDate(entry.date)}</p>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              {entry.position ? (
                                <span className="text-sm text-fg-muted">
                                  {entry.position}º
                                </span>
                              ) : (
                                <span className="text-xs text-fg-muted italic">Posição não definida</span>
                              )}
                              <span className={`text-sm font-semibold ${entry.points > 0 ? 'text-primary-soft-fg' : 'text-fg-muted'}`}>
                                +{entry.points} pts
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <PlayerForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={() => load()}
        player={editing}
      />

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={handleDelete}
        title="Remover jogador"
        message={`Deseja remover ${removing?.name}? O histórico em torneios não será afetado.`}
        confirmLabel="Remover"
      />
    </div>
  )
}