import { useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Plus, Shuffle, Trash2, ArrowLeft, ArrowRight, Crown, Network, Users, Check, CalendarDays, MapPin, Gift, Minus,
} from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { TeamForm } from './TeamForm'
import { TournamentSignupPanel } from './TournamentSignupPanel'
import type { Tournament, TournamentStatus } from '../../types/tournament'
import { parsePlayers } from '../../types/tournament'
import * as tournamentsApi from '../../api/tournaments.api'
import { formatDate } from '../../utils/date'
import { formatCurrency, displayPhone } from '../../utils/format'
import { cn } from '../../utils/cn'
import {
  MATCH_TYPE_LABELS, STATUS_STEPS, STATUS_STYLE, AVATAR_COLORS, initial, countdownLabel,
} from './tournamentUi'

interface TournamentDetailProps {
  tournament: Tournament
  onRefresh: () => void
}

const STATUS_FLOW: Record<TournamentStatus, TournamentStatus | null> = {
  DRAFT: 'OPEN',
  OPEN: 'IN_PROGRESS',
  IN_PROGRESS: 'FINISHED',
  FINISHED: null,
  CANCELLED: null,
}

const STATUS_LABELS: Record<TournamentStatus, string> = {
  DRAFT: 'Abrir inscrições',
  OPEN: 'Iniciar torneio',
  IN_PROGRESS: 'Finalizar torneio',
  FINISHED: '',
  CANCELLED: '',
}

/** Quantos cards de "vaga disponível" mostrar no máximo (o resto vira "+N vagas"). */
const MAX_EMPTY_SLOTS = 3

export function TournamentDetail({ tournament, onRefresh }: TournamentDetailProps) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState<'teams' | 'bracket'>(searchParams.get('tab') === 'bracket' ? 'bracket' : 'teams')
  const [teamFormOpen, setTeamFormOpen] = useState(false)
  const [removeTeamId, setRemoveTeamId] = useState<string | null>(null)
  const [drawingBracket, setDrawingBracket] = useState(false)
  const [drawingPairs, setDrawingPairs] = useState(false)
  const [playersPerTeam, setPlayersPerTeam] = useState(5)
  const [updatingStatus, setUpdatingStatus] = useState(false)

  const [confirmDrawAction, setConfirmDrawAction] = useState<null | 'bracket' | 'pairs' | 'teams'>(null)

  const matchType = tournament.matchType ?? 'TEAM'
  const hasBracketDraw = tournament.teams.some((t) => t.groupNumber)
  const hasBracketResults = parseBracketData(tournament.bracketData).length > 0
  const nextStatus = STATUS_FLOW[tournament.status]
  const canSetChampion = tournament.status === 'IN_PROGRESS' || tournament.status === 'FINISHED'
  const isEditable = tournament.status !== 'FINISHED' && tournament.status !== 'CANCELLED'
  const st = STATUS_STYLE[tournament.status] ?? STATUS_STYLE.DRAFT
  const currentStep = STATUS_STEPS.findIndex((s) => s.status === tournament.status)

  const count = tournament.teams.length
  const pct = tournament.maxTeams > 0 ? Math.min(100, Math.round((count / tournament.maxTeams) * 100)) : 0
  const isFull = count >= tournament.maxTeams
  const canAdd = isEditable && !isFull && !hasBracketDraw
  const freeSlots = Math.max(0, tournament.maxTeams - count)
  const shownEmpty = isEditable ? Math.min(freeSlots, MAX_EMPTY_SLOTS) : 0

  const participantLabel =
    matchType === 'INDIVIDUAL' ? 'Participantes'
    : matchType === 'DOUBLES' ? 'Duplas'
    : 'Equipes'

  const addLabel =
    matchType === 'INDIVIDUAL' ? 'Adicionar participante'
    : matchType === 'DOUBLES' ? 'Adicionar jogador'
    : 'Adicionar equipe'

  async function handleStatusChange() {
    if (!nextStatus) return
    setUpdatingStatus(true)
    try {
      await tournamentsApi.updateTournamentStatus(tournament.id, nextStatus)
      toast.success('Status atualizado')
      onRefresh()
    } catch {
      toast.error('Erro ao atualizar status')
    } finally {
      setUpdatingStatus(false)
    }
  }

  async function handleDrawBracket() {
    setDrawingBracket(true)
    try {
      await tournamentsApi.performDraw(tournament.id)
      toast.success('Confrontos sorteados!')
      onRefresh()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message
      toast.error(msg ?? 'Erro ao sortear')
    } finally {
      setDrawingBracket(false)
    }
  }

  async function handleDrawPairs() {
    setDrawingPairs(true)
    try {
      await tournamentsApi.drawPairs(tournament.id)
      toast.success('Duplas sorteadas!')
      onRefresh()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message
      toast.error(msg ?? 'Erro ao sortear duplas')
    } finally {
      setDrawingPairs(false)
    }
  }

  async function handleDrawTeams() {
    const n = playersPerTeam
    if (!n || n < 2) { toast.error('Mínimo 2 jogadores por equipe'); return }
    setDrawingPairs(true)
    try {
      await tournamentsApi.drawTeamGroups(tournament.id, n)
      toast.success('Equipes sorteadas!')
      onRefresh()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message
      toast.error(msg ?? 'Erro ao sortear equipes')
    } finally {
      setDrawingPairs(false)
    }
  }

  async function handleRemoveTeam() {
    if (!removeTeamId) return
    try {
      await tournamentsApi.removeTeam(tournament.id, removeTeamId)
      toast.success('Removido')
      setRemoveTeamId(null)
      onRefresh()
    } catch {
      toast.error('Erro ao remover')
    }
  }

  function openBracket() {
    window.open(`/tournaments/${tournament.id}/bracket?readonly=1`, '_blank', 'width=1400,height=900')
  }

  function requestDraw(action: 'bracket' | 'pairs' | 'teams') {
    if (hasBracketDraw || hasBracketResults) {
      setConfirmDrawAction(action)
      return
    }
    runDraw(action)
  }

  function runDraw(action: 'bracket' | 'pairs' | 'teams') {
    if (action === 'bracket') handleDrawBracket()
    else if (action === 'pairs') handleDrawPairs()
    else handleDrawTeams()
  }

  function confirmDraw() {
    if (!confirmDrawAction) return
    const action = confirmDrawAction
    setConfirmDrawAction(null)
    runDraw(action)
  }

  return (
    <Layout title={tournament.name} breadcrumb="Torneios">
      <div className="flex flex-col gap-6 max-w-[1400px]">

        {/* ── Hero ── */}
        <section className="relative overflow-hidden rounded-3xl bg-orange-500 text-white p-5 sm:p-7">
          {tournament.imageUrl && (
            <>
              <img src={tournament.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
              <div className="absolute inset-0 bg-orange-900/80" />
            </>
          )}
          {!tournament.imageUrl && (
            <Crown size={220} strokeWidth={1} className="absolute -right-10 -bottom-16 text-white/10" aria-hidden="true" />
          )}

          <div className="relative flex flex-col gap-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-3 min-w-0">
                <button
                  onClick={() => navigate('/tournaments')}
                  className="self-start h-8 px-3 rounded-full border border-white/40 bg-black/15 hover:bg-black/25 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <ArrowLeft size={14} /> Torneios
                </button>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl sm:text-4xl font-extrabold italic tracking-tight break-words">{tournament.name}</h1>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white text-xs font-bold text-gray-800">
                    <span className={cn('w-2 h-2 rounded-full', st.dot)} />
                    {st.label}
                  </span>
                </div>
                <p className="text-sm sm:text-base font-medium text-white/90">
                  {tournament.sport} · {MATCH_TYPE_LABELS[matchType]}
                  {tournament.court ? ` · ${tournament.court.name}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={openBracket}
                  className="h-11 px-4 rounded-xl border border-white/50 hover:bg-white/10 font-bold text-sm inline-flex items-center gap-2 transition-colors"
                >
                  <Network size={16} /> Exibir chaveamento
                </button>
                {nextStatus && (
                  <button
                    onClick={handleStatusChange}
                    disabled={updatingStatus}
                    className="h-11 px-5 rounded-xl bg-white text-orange-700 hover:bg-orange-50 font-extrabold text-sm inline-flex items-center gap-2 disabled:opacity-60 transition-colors"
                  >
                    {STATUS_LABELS[tournament.status]} <ArrowRight size={16} />
                  </button>
                )}
              </div>
            </div>

            {/* Stepper */}
            {tournament.status === 'CANCELLED' ? (
              <p className="text-sm font-semibold bg-black/20 rounded-xl px-4 py-2 self-start">Este torneio foi cancelado.</p>
            ) : (
              <ol aria-label="Etapas do torneio" className="grid grid-cols-4 gap-2 sm:gap-3">
                {STATUS_STEPS.map((s, i) => {
                  const done = i < currentStep
                  const current = i === currentStep
                  return (
                    <li key={s.status} className="flex flex-col gap-2 min-w-0" aria-current={current ? 'step' : undefined}>
                      <div className={cn('h-1 rounded-full', i <= currentStep ? 'bg-white' : 'bg-white/30')} />
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={cn(
                          'w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0',
                          done || current ? 'bg-white text-orange-700' : 'border-[1.5px] border-white/60 text-white',
                        )}>
                          {done ? <Check size={13} strokeWidth={3} /> : i + 1}
                        </span>
                        <span className={cn('text-xs sm:text-sm truncate', current ? 'font-extrabold' : 'font-medium text-white/85')}>
                          {s.label}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        </section>

        {/* ── Info cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <InfoCard icon={<CalendarDays size={16} />} label="Período">
            <p className="font-extrabold text-fg">
              {formatDate(tournament.startDate)} – {formatDate(tournament.endDate)}
            </p>
            <p className="text-xs text-fg-muted mt-1">{countdownLabel(tournament)}</p>
          </InfoCard>

          <InfoCard icon={<MapPin size={16} />} label="Arena">
            <p className="font-extrabold text-fg truncate">{tournament.court?.name ?? 'Não definida'}</p>
            {tournament.court?.type && <p className="text-xs text-fg-muted mt-1">{tournament.court.type}</p>}
          </InfoCard>

          <InfoCard icon={<Users size={16} />} label={participantLabel} aside={`${pct}%`}>
            <p className="text-xl font-bold text-fg tabular-nums">{count} / {tournament.maxTeams}</p>
            <div className="h-1.5 rounded-full bg-surface-hover overflow-hidden mt-2">
              <div className={cn('h-full rounded-full', isFull ? 'bg-tone-green-solid' : 'bg-orange-500')} style={{ width: `${pct}%` }} />
            </div>
          </InfoCard>

          <InfoCard icon={<Gift size={16} />} label="Premiação">
            <p className="font-extrabold text-fg line-clamp-2">{tournament.prizeInfo || 'Não informada'}</p>
          </InfoCard>
        </div>

        {/* ── Inscrição pelo link + cupons ── */}
        {tournament.publicSignup && <TournamentSignupPanel tournament={tournament} canEdit={isEditable} />}

        {/* ── Campeão ── */}
        {canSetChampion && (
          <div className={cn(
            'rounded-2xl p-4 sm:p-5 flex items-center gap-4 border',
            tournament.champion
              ? 'bg-tone-amber-bg border-tone-amber-solid/30'
              : 'bg-surface border-border',
          )}>
            <span className="w-12 h-12 rounded-xl bg-tone-amber-bg text-tone-amber-solid flex items-center justify-center shrink-0">
              <Crown size={22} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-fg-muted">Campeão</p>
              {tournament.champion ? (
                <p className="text-lg sm:text-xl font-extrabold text-tone-amber-fg truncate">{tournament.champion}</p>
              ) : (
                <p className="text-sm text-fg-muted">Será definido automaticamente ao concluir o chaveamento</p>
              )}
            </div>
          </div>
        )}

        {/* ── Tabs + ações ── */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Seções do torneio" className="inline-flex rounded-xl bg-surface-hover p-1 gap-1">
            {(['teams', 'bracket'] as const).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  'h-10 px-4 rounded-lg text-sm font-bold transition-colors inline-flex items-center gap-2',
                  tab === t
                    ? 'bg-surface text-fg shadow-card'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                {t === 'teams' ? (
                  <>{participantLabel} <span className="text-xs opacity-70 tabular-nums">{count}</span></>
                ) : 'Chaveamento'}
              </button>
            ))}
          </div>

          {tab === 'teams' && isEditable && (
            <div className="flex flex-wrap items-center gap-2">
              {matchType === 'DOUBLES' && count >= 2 && (
                <Button variant="secondary" loading={drawingPairs} onClick={() => requestDraw('pairs')} className="h-11 rounded-xl font-bold">
                  <Shuffle size={15} /> Sortear duplas
                </Button>
              )}
              {matchType === 'TEAM' && count >= 2 && (
                <>
                  <div className="h-11 flex items-center rounded-xl border border-border bg-surface overflow-hidden">
                    <span className="text-xs text-fg-muted px-3 inline-flex items-center gap-1 whitespace-nowrap">
                      <Users size={13} /> p/ equipe
                    </span>
                    <button
                      aria-label="Diminuir jogadores por equipe"
                      onClick={() => setPlayersPerTeam((n) => Math.max(2, n - 1))}
                      className="w-9 h-full flex items-center justify-center text-fg hover:bg-surface-hover border-l border-border"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-8 text-center text-sm font-bold text-fg tabular-nums">{playersPerTeam}</span>
                    <button
                      aria-label="Aumentar jogadores por equipe"
                      onClick={() => setPlayersPerTeam((n) => Math.min(20, n + 1))}
                      className="w-9 h-full flex items-center justify-center text-fg hover:bg-surface-hover"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <Button variant="secondary" loading={drawingPairs} onClick={() => requestDraw('teams')} className="h-11 rounded-xl font-bold">
                    <Shuffle size={15} /> Sortear equipes
                  </Button>
                </>
              )}
              <Button
                onClick={() => setTeamFormOpen(true)}
                disabled={!canAdd}
                title={hasBracketDraw ? 'Refaça o sorteio após adicionar novos participantes' : undefined}
                className="h-11 rounded-xl font-bold"
              >
                <Plus size={15} /> {addLabel}
              </Button>
            </div>
          )}

          {tab === 'bracket' && isEditable && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-fg-muted">
                {hasBracketDraw ? 'Sorteio realizado — você pode refazer' : 'Sorteia quem enfrenta quem na 1ª rodada'}
              </p>
              <Button loading={drawingBracket} onClick={() => requestDraw('bracket')} className="h-11 rounded-xl font-bold">
                <Shuffle size={15} />
                {hasBracketDraw ? 'Refazer sorteio' : 'Sortear confrontos'}
              </Button>
            </div>
          )}
        </div>

        {/* ── Tab: Participantes/Duplas/Equipes ── */}
        {tab === 'teams' && (
          count === 0 && !canAdd ? (
            <p className="text-sm text-fg-muted text-center py-10">
              {matchType === 'INDIVIDUAL' ? 'Nenhum participante inscrito'
                : matchType === 'DOUBLES' ? 'Nenhum jogador inscrito'
                : 'Nenhuma equipe inscrita'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
              {tournament.teams.map((team, idx) => {
                const players = parsePlayers(team.players)
                const isChampion = tournament.champion === team.name
                const photo = players[0]?.photo
                return (
                  <div
                    key={team.id}
                    className={cn(
                      'rounded-2xl border p-4 flex flex-col gap-3 transition-shadow hover:shadow-md',
                      isChampion
                        ? 'bg-tone-amber-bg border-tone-amber-solid/40'
                        : 'bg-surface border-border',
                    )}
                  >
                    <div className="flex items-center gap-3">
                      {photo ? (
                        <img src={photo} alt={team.name} className="w-11 h-11 rounded-xl object-cover border border-border shrink-0" />
                      ) : (
                        <span className={cn(
                          'w-11 h-11 rounded-xl flex items-center justify-center text-sm font-extrabold shrink-0 tabular-nums',
                          team.groupNumber
                            ? 'bg-primary-soft text-primary-soft-fg'
                            : 'bg-tone-gray-bg text-tone-gray-fg',
                        )}>
                          {team.groupNumber ? `#${team.groupNumber}` : initial(team.name)}
                        </span>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-extrabold text-fg truncate">{team.name}</p>
                          {isChampion && (
                            <span className="text-[11px] font-bold bg-tone-amber-bg text-tone-amber-fg px-2 py-0.5 rounded-full inline-flex items-center gap-1 shrink-0">
                              <Crown size={10} /> Campeão
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-fg-muted">
                          {team.groupNumber ? `Seed #${team.groupNumber}` : `Inscrição ${idx + 1}`}
                          {matchType !== 'INDIVIDUAL' && players.length > 0 ? ` · ${players.length} jogador${players.length > 1 ? 'es' : ''}` : ''}
                        </p>
                      </div>
                      {isEditable && (
                        <button
                          onClick={() => setRemoveTeamId(team.id)}
                          aria-label={`Remover ${team.name}`}
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-fg-muted bg-surface-hover hover:text-tone-red-fg hover:bg-tone-red-bg transition-colors shrink-0"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>

                    {(team.contactPhone || team.fee != null) && (
                      <p className="text-[11px] text-fg-muted -mt-1">
                        {team.source === 'PUBLIC' && <span className="font-semibold text-link">Pelo link · </span>}
                        {team.contactName ? `${team.contactName}` : ''}
                        {team.contactPhone ? ` · ${displayPhone(team.contactPhone)}` : ''}
                        {team.fee != null ? ` · ${formatCurrency(Number(team.fee))} a pagar` : ''}
                        {team.couponCode ? ` (cupom ${team.couponCode})` : ''}
                      </p>
                    )}

                    {matchType !== 'INDIVIDUAL' && players.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {players.map((p, i) => (
                          <span key={i} className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-surface-hover text-xs font-semibold text-fg">
                            {p.photo ? (
                              <img src={p.photo} alt="" className="w-5 h-5 rounded-full object-cover" />
                            ) : (
                              <span className={cn('w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white', AVATAR_COLORS[(idx + i) % AVATAR_COLORS.length])}>
                                {initial(p.name)}
                              </span>
                            )}
                            {p.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}

              {Array.from({ length: shownEmpty }).map((_, i) => (
                <button
                  key={`empty-${i}`}
                  onClick={() => setTeamFormOpen(true)}
                  disabled={!canAdd}
                  title={hasBracketDraw ? 'Refaça o sorteio após adicionar novos participantes' : undefined}
                  className="min-h-[96px] rounded-2xl border-2 border-dashed border-border text-fg-muted font-bold text-sm inline-flex items-center justify-center gap-2 enabled:hover:border-primary-500 enabled:hover:text-link disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  <Plus size={16} />
                  {i === shownEmpty - 1 && freeSlots > shownEmpty
                    ? `+${freeSlots - shownEmpty + 1} vagas disponíveis`
                    : `Vaga ${count + i + 1} disponível`}
                </button>
              ))}
            </div>
          )
        )}

        {/* ── Tab: Chaveamento ── */}
        {tab === 'bracket' && (
          <div className="flex flex-col gap-6">
            {!hasBracketDraw ? (
              <div className="text-center py-14 rounded-2xl border-2 border-dashed border-border text-fg-muted">
                <Network size={40} className="mx-auto mb-3 text-fg-muted/60" />
                <p className="text-sm font-semibold">Nenhum sorteio de confrontos realizado ainda.</p>
                {isEditable && <p className="text-xs mt-1">Clique em "Sortear confrontos" para definir a 1ª rodada.</p>}
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                    <h3 className="text-base font-extrabold text-fg">Chaveamento completo</h3>
                    <p className="text-xs text-fg-muted">Clique em um participante para avançá-lo de fase</p>
                  </div>
                  <BracketPreview tournament={tournament} matchType={matchType} onRefresh={onRefresh} />
                </div>

                <div className="flex flex-col gap-3">
                  <h3 className="text-sm font-extrabold text-fg">Confrontos da 1ª rodada</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {buildFirstRoundMatches(tournament.teams).map((match, i) => (
                      <div key={i} className="bg-surface border border-border rounded-2xl p-4 flex flex-col gap-2">
                        <div className="text-[11px] font-bold text-fg-muted uppercase tracking-wider">Jogo {i + 1}</div>
                        <MatchSlotRow team={match.team1} seed={match.seed1} matchType={matchType} />
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-px bg-surface-hover" />
                          <span className="text-[11px] font-extrabold text-fg-muted">VS</span>
                          <div className="flex-1 h-px bg-surface-hover" />
                        </div>
                        <MatchSlotRow team={match.team2} seed={match.seed2} matchType={matchType} />
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <TeamForm
        open={teamFormOpen}
        onClose={() => setTeamFormOpen(false)}
        onSuccess={onRefresh}
        tournamentId={tournament.id}
        matchType={matchType}
      />

      <ConfirmDialog
        open={!!removeTeamId}
        onClose={() => setRemoveTeamId(null)}
        onConfirm={handleRemoveTeam}
        title="Remover"
        message="Deseja remover este registro do torneio?"
        confirmLabel="Remover"
      />

      <ConfirmDialog
        open={!!confirmDrawAction}
        onClose={() => setConfirmDrawAction(null)}
        onConfirm={confirmDraw}
        loading={drawingBracket || drawingPairs}
        title="Refazer sorteio"
        message="Já existe um sorteio realizado, com possíveis resultados registrados no chaveamento. Refazer o sorteio vai apagar os confrontos e resultados atuais. Deseja continuar?"
        confirmLabel="Refazer Sorteio"
      />
    </Layout>
  )
}

function InfoCard({
  icon, label, aside, children,
}: { icon: ReactNode; label: string; aside?: string; children: ReactNode }) {
  return (
    <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 min-w-0">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-fg-muted mb-2">
        <span className="inline-flex items-center gap-1.5">{icon}{label}</span>
        {aside && <span className="tabular-nums">{aside}</span>}
      </div>
      {children}
    </div>
  )
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

interface FirstRoundMatch {
  team1: Tournament['teams'][0]
  team2: Tournament['teams'][0] | null
  seed1: number
  seed2: number
}

function buildFirstRoundMatches(teams: Tournament['teams']): FirstRoundMatch[] {
  const seeded = [...teams]
    .filter(t => t.groupNumber)
    .sort((a, b) => (a.groupNumber ?? 0) - (b.groupNumber ?? 0))
  const unseeded = teams.filter(t => !t.groupNumber)
  const ordered = [...seeded, ...unseeded]

  const matches: FirstRoundMatch[] = []
  for (let i = 0; i < ordered.length; i += 2) {
    matches.push({
      team1: ordered[i],
      team2: ordered[i + 1] ?? null,
      seed1: i + 1,
      seed2: i + 2,
    })
  }
  return matches
}

function MatchSlotRow({ team, seed, matchType }: { team: Tournament['teams'][0] | null; seed: number; matchType: string }) {
  if (!team) {
    return (
      <div className="flex items-center gap-2 text-fg-muted text-sm italic">
        <div className="w-6 h-6 rounded-full bg-surface-hover flex items-center justify-center text-[10px] font-bold text-fg-muted">{seed}</div>
        <span>BYE</span>
      </div>
    )
  }
  const players = parsePlayers(team.players)
  const photo = players[0]?.photo
  return (
    <div className="flex items-center gap-2">
      <div className="w-6 h-6 rounded-md bg-primary-soft flex items-center justify-center text-[10px] font-extrabold text-primary-soft-fg shrink-0">{seed}</div>
      {photo
        ? <img src={photo} alt={team.name} className="w-7 h-7 rounded-full object-cover border border-border shrink-0" />
        : <div className="w-7 h-7 rounded-full bg-surface-hover flex items-center justify-center text-xs font-bold text-fg-muted shrink-0">{team.name.charAt(0).toUpperCase()}</div>
      }
      <div className="min-w-0">
        <p className="text-sm font-semibold text-fg truncate">{team.name}</p>
        {matchType === 'TEAM' && players.length > 1 && (
          <p className="text-[11px] text-fg-muted truncate">{players.map(p => p.name).join(', ')}</p>
        )}
      </div>
    </div>
  )
}

// ─── Bracket preview (interactive) ───────────────────────────────────────────

const SLOT_H = 48

interface BracketResult {
  round: number
  matchIndex: number
  winnerId: string | null
}

interface InteractiveMatch {
  team1: Tournament['teams'][0] | null
  team2: Tournament['teams'][0] | null
  winnerId: string | null
  round: number
  matchIndex: number
}

interface BracketRound { name: string; matches: InteractiveMatch[] }

const ROUND_NAMES: Record<number, string> = { 2: 'Final', 4: 'Semifinal', 8: 'Quartas', 16: 'Oitavas', 32: 'Round 32' }

function parseBracketData(bracketData?: string | null): BracketResult[] {
  if (!bracketData) return []
  try { return JSON.parse(bracketData) as BracketResult[] } catch { return [] }
}

function buildInteractiveRounds(teams: Tournament['teams'], bracketData: BracketResult[]): BracketRound[] {
  const winnerMap = new Map<string, string | null>()
  for (const b of bracketData) winnerMap.set(`${b.round}_${b.matchIndex}`, b.winnerId)

  const seeded = [...teams].sort((a, b) => (a.groupNumber ?? 999) - (b.groupNumber ?? 999))
  let size = 1
  while (size < seeded.length) size *= 2
  const rounds: BracketRound[] = []

  for (let r = 0; r < Math.log2(size); r++) {
    const matchCount = size / Math.pow(2, r + 1)
    const teamsInRound = size / Math.pow(2, r)
    const matches: InteractiveMatch[] = []
    for (let m = 0; m < matchCount; m++) {
      let team1: Tournament['teams'][0] | null = null
      let team2: Tournament['teams'][0] | null = null
      if (r === 0) {
        team1 = seeded[m * 2] ?? null
        team2 = seeded[m * 2 + 1] ?? null
      } else {
        const w1 = winnerMap.get(`${r - 1}_${m * 2}`) ?? null
        const w2 = winnerMap.get(`${r - 1}_${m * 2 + 1}`) ?? null
        team1 = w1 ? (teams.find(t => t.id === w1) ?? null) : null
        team2 = w2 ? (teams.find(t => t.id === w2) ?? null) : null
      }
      const winnerId = winnerMap.get(`${r}_${m}`) ?? null
      matches.push({ team1, team2, winnerId, round: r, matchIndex: m })
    }
    rounds.push({ name: ROUND_NAMES[teamsInRound] ?? `R${r + 1}`, matches })
  }
  return rounds
}

interface BracketPreviewProps {
  tournament: Tournament
  matchType: string
  onRefresh: () => void
}

function BracketPreview({ tournament, matchType, onRefresh }: BracketPreviewProps) {
  const [savingKey, setSavingKey] = useState<string | null>(null)

  if (tournament.teams.length === 0) return null

  const bracketData = parseBracketData(tournament.bracketData)
  const rounds = buildInteractiveRounds(tournament.teams, bracketData)

  async function handleClickTeam(match: InteractiveMatch, clicked: Tournament['teams'][0]) {
    const newWinnerId = match.winnerId === clicked.id ? null : clicked.id
    const key = `${match.round}_${match.matchIndex}`
    setSavingKey(key)
    try {
      if (newWinnerId !== match.winnerId) {
        let size = 1
        while (size < tournament.teams.length) size *= 2
        const totalRounds = Math.log2(size)
        for (let r = match.round + 1; r < totalRounds; r++) {
          const mIdx = Math.floor(match.matchIndex / Math.pow(2, r - match.round))
          const hasEntry = bracketData.some((b) => b.round === r && b.matchIndex === mIdx)
          if (hasEntry) {
            await tournamentsApi.saveBracketMatch(tournament.id, { round: r, matchIndex: mIdx, winnerId: null })
          }
        }
      }
      await tournamentsApi.saveBracketMatch(tournament.id, {
        round: match.round,
        matchIndex: match.matchIndex,
        winnerId: newWinnerId,
      })
      onRefresh()
    } catch {
      toast.error('Erro ao salvar resultado')
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <div className="overflow-x-auto pb-4">
      <div className="flex items-start gap-1 min-w-max">
        {rounds.map((round, rIdx) => (
          <div key={rIdx} className="flex flex-col shrink-0" style={{ paddingTop: SLOT_H * (Math.pow(2, rIdx) - 1) }}>
            <div className="text-center text-xs font-bold italic text-fg-muted uppercase tracking-wider mb-2 px-2 whitespace-nowrap">
              {round.name}
            </div>
            <div className="flex flex-col" style={{ gap: 2 * SLOT_H * (Math.pow(2, rIdx) - 1) }}>
              {round.matches.map((match, mIdx) => {
                const key = `${match.round}_${match.matchIndex}`
                return (
                  <div key={mIdx} className={`flex items-center transition-opacity ${savingKey === key ? 'opacity-60' : ''}`}>
                    <div className="w-52 border border-border rounded-xl overflow-hidden bg-surface shadow-card">
                      <BracketSlotCell match={match} teamSlot="team1" matchType={matchType} onClickTeam={handleClickTeam} />
                      <div className="border-t border-border" />
                      <BracketSlotCell match={match} teamSlot="team2" matchType={matchType} onClickTeam={handleClickTeam} />
                    </div>
                    {rIdx < rounds.length - 1 && <div className="w-4 border-t border-border" />}
                  </div>
                )
              })}
            </div>
          </div>
        ))}

        {/* Champion slot */}
        <div className="flex flex-col shrink-0 ml-1" style={{ paddingTop: SLOT_H * (Math.pow(2, rounds.length) - 1) }}>
          <div className="flex items-center justify-center gap-1 text-xs font-semibold text-tone-amber-solid uppercase tracking-wider mb-2 whitespace-nowrap"><Crown size={12} /> Campeão</div>
          <div className="w-52 border-2 border-tone-amber-solid/60 rounded-xl px-3 py-3 bg-tone-amber-bg text-center min-h-[48px] flex items-center justify-center">
            {tournament.champion
              ? <p className="text-sm font-bold text-tone-amber-fg">{tournament.champion}</p>
              : <p className="text-xs text-fg-muted">A definir</p>
            }
          </div>
        </div>
      </div>
    </div>
  )
}

function BracketSlotCell({
  match,
  teamSlot,
  matchType,
  onClickTeam,
}: {
  match: InteractiveMatch
  teamSlot: 'team1' | 'team2'
  matchType: string
  onClickTeam: (match: InteractiveMatch, team: Tournament['teams'][0]) => void
}) {
  const team = match[teamSlot]
  const isWinner = !!team && match.winnerId === team.id
  const isLoser = !!team && !!match.winnerId && match.winnerId !== team.id

  if (!team) {
    return (
      <div className="flex items-center gap-2 px-3 text-fg-muted text-xs italic" style={{ height: SLOT_H }}>
        {match.round === 0 ? 'BYE' : 'Aguardando'}
      </div>
    )
  }

  const players = parsePlayers(team.players)
  const photo = players[0]?.photo

  return (
    <button
      type="button"
      onClick={() => onClickTeam(match, team)}
      className={`w-full flex items-center gap-2 px-3 text-left transition-all ${
        isWinner ? 'bg-primary-soft' : isLoser ? 'opacity-40' : 'hover:bg-surface-hover'
      } cursor-pointer`}
      style={{ height: SLOT_H }}
    >
      {photo
        ? <img src={photo} alt={team.name} className="w-7 h-7 rounded-full object-cover border border-border shrink-0" />
        : <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
            isWinner ? 'bg-orange-500 text-white' : 'bg-surface-hover text-fg-muted'
          }`}>{team.name.charAt(0).toUpperCase()}</div>
      }
      <div className="min-w-0 flex-1">
        <p className={`text-xs font-semibold truncate ${isWinner ? 'text-primary-soft-fg font-extrabold' : 'text-fg'}`}>{team.name}</p>
        {matchType === 'TEAM' && players.length > 1 && (
          <p className="text-[10px] text-fg-muted truncate">{players.map(p => p.name).join(', ')}</p>
        )}
      </div>
      {isWinner && (
        <div className="w-4 h-4 rounded-full bg-orange-500 flex items-center justify-center shrink-0">
          <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      )}
    </button>
  )
}
