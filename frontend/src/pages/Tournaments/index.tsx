import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trophy, Search, Crown, Users, ChevronDown, ChevronUp, Pencil, Trash2, UserPlus } from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Select'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { TournamentForm } from './TournamentForm'
import { PlayerForm } from './PlayerForm'
import type { Tournament } from '../../types/tournament'
import * as tournamentsApi from '../../api/tournaments.api'
import * as playersApi from '../../api/players.api'
import type { Player } from '../../api/players.api'
import { TOURNAMENT_STATUS_LABELS } from '../../utils/format'
import { formatDate } from '../../utils/date'
import toast from 'react-hot-toast'

const MATCH_TYPE_LABELS: Record<string, string> = {
  INDIVIDUAL: 'Individual',
  DOUBLES: 'Duplas',
  TEAM: 'Equipes',
}

export default function TournamentsPage() {
  const [tab, setTab] = useState<'list' | 'players'>('list')
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [search, setSearch] = useState('')
  const navigate = useNavigate()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await tournamentsApi.listTournaments()
      setTournaments(data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function normalize(s: string) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  }

  const filtered = search.trim()
    ? tournaments.filter(t => {
        const q = normalize(search)
        return normalize(t.name).includes(q) || normalize(t.sport).includes(q)
      })
    : tournaments

  return (
    <Layout title="Torneios">
      <div className="flex flex-col gap-6">
        {/* Tabs */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex gap-1 border-b border-border w-full sm:w-auto">
            {(['list', 'players'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-2.5 text-sm font-semibold italic border-b-2 -mb-px transition-colors ${
                  tab === t
                    ? 'border-orange-500 text-fg'
                    : 'border-transparent text-fg-muted hover:text-fg'
                }`}
              >
                {t === 'list' ? 'Torneios' : 'Jogadores'}
              </button>
            ))}
          </div>
          {tab === 'list' && (
            <Button onClick={() => setFormOpen(true)}>
              <Plus size={16} /> Novo Torneio
            </Button>
          )}
        </div>

        {tab === 'list' && (
          <>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar torneio ou esporte..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-border bg-surface text-fg focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 outline-none"
              />
            </div>

            {loading ? (
              <div className="flex justify-center py-16">
                <Spinner size="lg" className="text-orange-500" />
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={<Trophy size={48} />}
                title={search ? 'Nenhum torneio encontrado' : 'Nenhum torneio cadastrado'}
                action={!search ? { label: 'Novo Torneio', onClick: () => setFormOpen(true) } : undefined}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filtered.map((t) => (
                  <div
                    key={t.id}
                    className="bg-surface rounded-xl border border-border shadow-card flex flex-col cursor-pointer hover:border-primary-500/40 hover:shadow-md transition-all overflow-hidden"
                    onClick={() => navigate(`/tournaments/${t.id}`)}
                  >
                    {t.imageUrl ? (
                      <div className="h-36 bg-surface-hover flex items-center justify-center overflow-hidden shrink-0">
                        <img src={t.imageUrl} alt={t.name} className="w-full h-full object-contain" />
                      </div>
                    ) : (
                      <div className="h-20 bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shrink-0">
                        <Trophy size={32} className="text-white opacity-60" />
                      </div>
                    )}

                    <div className="p-5 flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-bold italic text-fg truncate">{t.name}</h3>
                          <p className="text-sm text-fg-muted">{t.sport} · {MATCH_TYPE_LABELS[t.matchType] ?? 'Equipes'}</p>
                        </div>
                        <Badge label={TOURNAMENT_STATUS_LABELS[t.status]} status={t.status} />
                      </div>

                      <div className="text-sm text-fg-muted flex flex-col gap-1">
                        <p>{formatDate(t.startDate)} – {formatDate(t.endDate)}</p>
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span>Inscrições</span>
                            <span className="font-bold italic text-fg">{t._count?.teams ?? t.teams?.length ?? 0} / {t.maxTeams}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-surface-hover overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary-500"
                              style={{ width: `${Math.min(100, ((t._count?.teams ?? t.teams?.length ?? 0) / Math.max(1, t.maxTeams)) * 100)}%` }}
                            />
                          </div>
                        </div>
                        {t.prizeInfo && <p className="text-xs text-fg-muted truncate">{t.prizeInfo}</p>}
                      </div>

                      {t.champion && (
                        <div className="flex items-center gap-2 bg-tone-amber-bg border border-border rounded-lg px-3 py-2">
                          <Crown size={14} className="text-tone-amber-fg shrink-0" />
                          <span className="text-sm font-semibold text-tone-amber-fg truncate">{t.champion}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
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
    setLoading(true)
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
        onSuccess={load}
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