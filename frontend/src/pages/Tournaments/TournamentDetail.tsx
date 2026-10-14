import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Plus, Shuffle, Trash2, ArrowLeft, Crown, Network, Users, CalendarDays, MapPin, Gift, Check, Monitor,
} from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { Tabs } from '../../components/ui/Tabs'
import { TeamForm } from './TeamForm'
import type { Tournament, TournamentStatus } from '../../types/tournament'
import { parsePlayers } from '../../types/tournament'
import * as tournamentsApi from '../../api/tournaments.api'
import { formatDate } from '../../utils/date'
import { cn } from '../../utils/cn'
import { MATCH_TYPE_LABELS, STATUS_META, CourtArt, Avatar, AvatarStack } from './shared'

interface TournamentDetailProps {
  tournament: Tournament
  onRefresh: () => void
  /** Atualiza o torneio na tela na hora (antes da resposta do servidor). */
  onLocalUpdate?: (t: Tournament) => void
}

const STATUS_FLOW: Record<TournamentStatus, TournamentStatus | null> = {
  DRAFT: 'OPEN',
  OPEN: 'IN_PROGRESS',
  IN_PROGRESS: 'FINISHED',
  FINISHED: null,
  CANCELLED: null,
}

const NEXT_ACTION_LABEL: Record<TournamentStatus, string> = {
  DRAFT: 'Abrir inscrições',
  OPEN: 'Iniciar torneio',
  IN_PROGRESS: 'Finalizar torneio',
  FINISHED: '',
  CANCELLED: '',
}

const STEPS: { status: TournamentStatus; label: string }[] = [
  { status: 'DRAFT', label: 'Rascunho' },
  { status: 'OPEN', label: 'Inscrições' },
  { status: 'IN_PROGRESS', label: 'Em andamento' },
  { status: 'FINISHED', label: 'Finalizado' },
]

function apiMessage(err: unknown) {
  return (err as { response?: { data?: { message?: string } } }).response?.data?.message
}

export function TournamentDetail({ tournament, onRefresh, onLocalUpdate }: TournamentDetailProps) {
  const navigate = useNavigate()
  const [tab, setTab] = useState<'teams' | 'bracket'>('teams')
  const [teamFormOpen, setTeamFormOpen] = useState(false)
  const [removeTeamId, setRemoveTeamId] = useState<string | null>(null)
  const [drawingBracket, setDrawingBracket] = useState(false)
  const [drawingPairs, setDrawingPairs] = useState(false)
  const [playersPerTeam, setPlayersPerTeam] = useState('5')
  const [updatingStatus, setUpdatingStatus] = useState(false)

  const [confirmDrawAction, setConfirmDrawAction] = useState<null | 'bracket' | 'pairs' | 'teams'>(null)

  const matchType = tournament.matchType ?? 'TEAM'
  const hasBracketDraw = tournament.teams.some((t) => t.groupNumber)
  const hasBracketResults = parseBracketData(tournament.bracketData).length > 0
  const nextStatus = STATUS_FLOW[tournament.status]
  const isEditable = tournament.status !== 'FINISHED' && tournament.status !== 'CANCELLED'
  const meta = STATUS_META[tournament.status]

  const participantLabel =
    matchType === 'INDIVIDUAL' ? 'Participantes'
    : matchType === 'DOUBLES' ? 'Duplas'
    : 'Equipes'

  const addLabel =
    matchType === 'INDIVIDUAL' ? 'Adicionar participante'
    : matchType === 'DOUBLES' ? 'Adicionar jogador'
    : 'Adicionar equipe'

  // Atualiza a tela com o torneio que o servidor devolveu (sem nova consulta);
  // se a tela não souber fazer isso, recarrega.
  function applyServer(t: Tournament | undefined) {
    if (t && onLocalUpdate) onLocalUpdate(t)
    else onRefresh()
  }

  async function handleStatusChange() {
    if (!nextStatus) return
    setUpdatingStatus(true)
    try {
      await tournamentsApi.updateTournamentStatus(tournament.id, nextStatus)
      // Essa rota devolve o torneio sem os participantes: atualiza só a
      // situação na tela e busca o resto em seguida.
      onLocalUpdate?.({ ...tournament, status: nextStatus })
      toast.success(`Situação do torneio: ${STATUS_META[nextStatus].label.toLowerCase()}`)
      onRefresh()
    } catch {
      toast.error('Não foi possível mudar a situação do torneio')
    } finally {
      setUpdatingStatus(false)
    }
  }

  async function handleDrawBracket() {
    setDrawingBracket(true)
    try {
      const updated = await tournamentsApi.performDraw(tournament.id)
      toast.success('Confrontos sorteados!')
      applyServer(updated)
      setTab('bracket')
    } catch (err) {
      toast.error(apiMessage(err) ?? 'Erro ao sortear')
    } finally {
      setDrawingBracket(false)
    }
  }

  async function handleDrawPairs() {
    setDrawingPairs(true)
    try {
      const updated = await tournamentsApi.drawPairs(tournament.id)
      toast.success('Duplas sorteadas!')
      applyServer(updated)
    } catch (err) {
      toast.error(apiMessage(err) ?? 'Erro ao sortear duplas')
    } finally {
      setDrawingPairs(false)
    }
  }

  async function handleDrawTeams() {
    const n = parseInt(playersPerTeam, 10)
    if (!n || n < 2) { toast.error('Mínimo de 2 jogadores por equipe'); return }
    setDrawingPairs(true)
    try {
      const updated = await tournamentsApi.drawTeamGroups(tournament.id, n)
      toast.success('Equipes sorteadas!')
      applyServer(updated)
    } catch (err) {
      toast.error(apiMessage(err) ?? 'Erro ao sortear equipes')
    } finally {
      setDrawingPairs(false)
    }
  }

  async function handleRemoveTeam() {
    if (!removeTeamId) return
    const id = removeTeamId
    setRemoveTeamId(null)
    // Some da lista na hora; se o servidor recusar, volta.
    onLocalUpdate?.({ ...tournament, teams: tournament.teams.filter((t) => t.id !== id) })
    try {
      await tournamentsApi.removeTeam(tournament.id, id)
      toast.success('Removido do torneio')
    } catch {
      toast.error('Não foi possível remover')
    } finally {
      onRefresh()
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

  const stepIndex = STEPS.findIndex((s) => s.status === tournament.status)
  const fillPct = Math.round((Math.max(0, stepIndex) / (STEPS.length - 1)) * 100)
  const players = tournament.teams.flatMap((t) => parsePlayers(t.players))

  return (
    <Layout title={tournament.name} breadcrumb="Torneios">
      <div className="flex flex-col gap-6">

        {/* ── Capa do torneio ── */}
        <CourtArt status={tournament.status} className="rounded-2xl shadow-lift">
          <div className="flex flex-col gap-6 p-5 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/tournaments')}
                className="btn-press inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold italic text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              >
                <ArrowLeft size={16} /> Torneios
              </button>
              <span className="ml-auto inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold italic text-white backdrop-blur">
                {tournament.status === 'IN_PROGRESS' && <span className="live-dot !bg-[#FF3B30]" />}
                {meta.label}
              </span>
            </div>

            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex min-w-0 items-start gap-4">
                {tournament.imageUrl && (
                  <img src={tournament.imageUrl} alt="" className="hidden h-20 w-20 shrink-0 rounded-xl bg-white object-contain p-1.5 sm:block" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold italic text-white/60">{tournament.sport} · {MATCH_TYPE_LABELS[matchType]}</p>
                  <h2 className="mt-1 text-2xl font-black italic leading-tight tracking-tight sm:text-4xl">{tournament.name}</h2>
                  <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-white/75">
                    <span className="flex items-center gap-1.5"><CalendarDays size={15} /> {formatDate(tournament.startDate)} a {formatDate(tournament.endDate)}</span>
                    {tournament.court && <span className="flex items-center gap-1.5"><MapPin size={15} /> {tournament.court.name} ({tournament.court.type})</span>}
                    <span className="flex items-center gap-1.5"><Users size={15} /> {tournament.teams.length} de {tournament.maxTeams} vagas</span>
                    {tournament.prizeInfo && <span className="flex items-center gap-1.5"><Gift size={15} /> {tournament.prizeInfo}</span>}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openBracket}
                  className="btn-press inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-sm font-semibold italic text-white backdrop-blur transition-colors hover:bg-white/15"
                >
                  <Monitor size={16} /> Abrir no telão
                </button>
                {nextStatus && (
                  <button
                    type="button"
                    onClick={handleStatusChange}
                    disabled={updatingStatus}
                    className="btn-press inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold italic text-[#0F1013] transition-colors hover:bg-white/90 disabled:opacity-60"
                  >
                    {updatingStatus ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Check size={16} />}
                    {NEXT_ACTION_LABEL[tournament.status]}
                  </button>
                )}
              </div>
            </div>

            {/* Etapas do torneio */}
            {tournament.status !== 'CANCELLED' && (
              <ol className="relative grid grid-cols-4" aria-label="Etapas do torneio">
                <span className="absolute left-[12.5%] right-[12.5%] top-[9px] h-[2px] rounded-full bg-white/15" aria-hidden />
                <span
                  className="absolute left-[12.5%] top-[9px] h-[2px] rounded-full bg-white transition-[width] duration-700 ease-out"
                  style={{ width: `${0.75 * fillPct}%` }}
                  aria-hidden
                />
                {STEPS.map((step, i) => {
                  const done = i < stepIndex
                  const current = i === stepIndex
                  return (
                    <li key={step.status} className="relative flex flex-col items-center gap-2 text-center" aria-current={current ? 'step' : undefined}>
                      <span
                        className={cn(
                          'grid h-5 w-5 place-items-center rounded-full border-2 transition-colors duration-500',
                          done && 'border-white bg-white text-[#0F1013]',
                          current && 'border-white',
                          !done && !current && 'border-white/30 bg-[#0F1013]',
                        )}
                        style={current ? { background: 'rgb(var(--accent))', boxShadow: '0 0 0 5px rgb(var(--accent) / 0.35)' } : undefined}
                      >
                        {done && <Check size={11} strokeWidth={3.5} />}
                      </span>
                      <span className={cn('text-[11px] font-semibold italic sm:text-xs', current ? 'text-white' : done ? 'text-white/70' : 'text-white/40')}>
                        {step.label}
                      </span>
                    </li>
                  )
                })}
              </ol>
            )}

            {tournament.champion && (
              <div className="anim-pop relative flex items-center gap-4 overflow-hidden rounded-xl border border-gold-400/50 bg-gradient-to-r from-gold-400/25 via-gold-400/10 to-transparent p-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-gold-300 to-gold-500 text-[#0F1013] shadow-[0_0_30px_rgba(232,185,49,0.5)]">
                  <Crown size={24} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold italic text-gold-300">Campeão</p>
                  <p className="truncate text-xl font-black italic text-white">{tournament.champion}</p>
                </div>
              </div>
            )}
          </div>
        </CourtArt>

        {/* ── Abas ── */}
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'teams', label: <><Users size={15} /> {participantLabel}</>, count: tournament.teams.length },
            { value: 'bracket', label: <><Network size={15} /> Chaveamento</> },
          ]}
        />

        {/* ── Participantes/Duplas/Equipes ── */}
        {tab === 'teams' && (
          <div key="teams" className="anim-fade-up flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1">
                <p className="text-sm text-fg-muted">
                  {tournament.teams.length} de {tournament.maxTeams} vagas preenchidas
                </p>
                {players.length > 0 && matchType !== 'INDIVIDUAL' && (
                  <p className="text-xs text-fg-muted/80">{players.length} jogadores no total</p>
                )}
              </div>

              {isEditable && matchType === 'DOUBLES' && tournament.teams.length >= 2 && (
                <Button variant="secondary" size="sm" loading={drawingPairs} onClick={() => requestDraw('pairs')}>
                  <Shuffle size={14} /> Sortear duplas
                </Button>
              )}
              {isEditable && matchType === 'TEAM' && tournament.teams.length >= 2 && (
                <div className="flex items-center gap-2">
                  <label className="flex items-center overflow-hidden rounded-lg border border-border bg-surface shadow-card">
                    <span className="whitespace-nowrap px-2.5 text-xs text-fg-muted">Jogadores por equipe</span>
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={playersPerTeam}
                      onChange={(e) => setPlayersPerTeam(e.target.value)}
                      className="w-12 border-l border-border bg-transparent py-1.5 text-center text-sm text-fg outline-none focus:bg-surface-hover"
                    />
                  </label>
                  <Button variant="secondary" size="sm" loading={drawingPairs} onClick={() => requestDraw('teams')}>
                    <Shuffle size={14} /> Sortear equipes
                  </Button>
                </div>
              )}

              {isEditable && (
                <Button
                  size="sm"
                  onClick={() => setTeamFormOpen(true)}
                  disabled={tournament.teams.length >= tournament.maxTeams || hasBracketDraw}
                  title={hasBracketDraw ? 'Refaça o sorteio depois de adicionar novos participantes' : undefined}
                >
                  <Plus size={14} /> {addLabel}
                </Button>
              )}
            </div>

            {tournament.teams.length === 0 ? (
              <EmptyState
                icon={<Users />}
                title={matchType === 'INDIVIDUAL' ? 'Ninguém inscrito ainda' : matchType === 'DOUBLES' ? 'Nenhum jogador inscrito' : 'Nenhuma equipe inscrita'}
                description={matchType === 'DOUBLES' ? 'Adicione os jogadores um a um e depois sorteie as duplas.' : undefined}
                action={isEditable ? { label: addLabel, onClick: () => setTeamFormOpen(true) } : undefined}
              />
            ) : (
              <div className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {tournament.teams.map((team) => {
                  const teamPlayers = parsePlayers(team.players)
                  const isChampion = tournament.champion === team.name
                  return (
                    <div
                      key={team.id}
                      className={cn(
                        'group relative flex items-center gap-3 rounded-xl border bg-surface p-4 shadow-card transition-shadow hover:shadow-lift',
                        isChampion ? 'border-gold-400/60 bg-gold-100/40 dark:bg-gold-400/10' : 'border-border',
                      )}
                    >
                      {teamPlayers.length > 1
                        ? <AvatarStack players={teamPlayers} max={3} size={34} />
                        : <Avatar name={team.name} photo={teamPlayers[0]?.photo} size={40} />}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-bold text-fg">{team.name}</p>
                          {isChampion && <Crown size={14} className="shrink-0 text-gold-500" aria-label="Campeão" />}
                        </div>
                        {teamPlayers.length > 1 && (
                          <p className="truncate text-xs text-fg-muted">{teamPlayers.map((p) => p.name).join(', ')}</p>
                        )}
                        {team.groupNumber && (
                          <span className="mt-1 inline-block rounded-full bg-primary-soft px-2 py-px text-[11px] font-bold italic text-primary-soft-fg">
                            Posição {team.groupNumber} no sorteio
                          </span>
                        )}
                      </div>
                      {isEditable && (
                        <button
                          onClick={() => setRemoveTeamId(team.id)}
                          aria-label={`Remover ${team.name}`}
                          className="rounded-lg p-1.5 text-fg-muted opacity-100 transition hover:bg-tone-red-bg hover:text-tone-red-fg sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Chaveamento ── */}
        {tab === 'bracket' && (
          <div key="bracket" className="anim-fade-up flex flex-col gap-5">
            {isEditable && (
              <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-card sm:flex-row sm:items-center">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-orange-500">
                  <Shuffle size={18} />
                </span>
                <div className="flex-1">
                  <p className="text-sm font-bold text-fg">{hasBracketDraw ? 'Sorteio feito' : 'Sortear os confrontos'}</p>
                  <p className="text-xs text-fg-muted">
                    {hasBracketDraw
                      ? 'Clique em quem venceu cada jogo para avançar de fase. Refazer o sorteio apaga os resultados.'
                      : 'Define aleatoriamente quem enfrenta quem na 1ª rodada.'}
                  </p>
                </div>
                <Button variant={hasBracketDraw ? 'secondary' : 'primary'} loading={drawingBracket} onClick={() => requestDraw('bracket')} disabled={tournament.teams.length < 2}>
                  <Shuffle size={15} /> {hasBracketDraw ? 'Refazer sorteio' : 'Sortear confrontos'}
                </Button>
              </div>
            )}

            {!hasBracketDraw ? (
              <EmptyState
                icon={<Network />}
                title="Chaveamento ainda não sorteado"
                description={isEditable ? 'Depois de inscrever todo mundo, sorteie os confrontos para montar a chave.' : undefined}
              />
            ) : (
              <BracketPreview
                tournament={tournament}
                matchType={matchType}
                onRefresh={onRefresh}
                onLocalUpdate={onLocalUpdate}
              />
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
        title="Remover do torneio"
        message="Tirar este registro do torneio? Dá para adicionar de novo depois."
        confirmLabel="Remover"
      />

      <ConfirmDialog
        open={!!confirmDrawAction}
        onClose={() => setConfirmDrawAction(null)}
        onConfirm={confirmDraw}
        loading={drawingBracket || drawingPairs}
        title="Refazer sorteio"
        message="Já existe um sorteio, talvez com resultados marcados no chaveamento. Refazer apaga os confrontos e resultados atuais. Continuar?"
        confirmLabel="Refazer sorteio"
      />
    </Layout>
  )
}

// ─── Chaveamento interativo ──────────────────────────────────────────────────

type Team = Tournament['teams'][0]

interface BracketResult {
  round: number
  matchIndex: number
  winnerId: string | null
}

interface InteractiveMatch {
  team1: Team | null
  team2: Team | null
  winnerId: string | null
  round: number
  matchIndex: number
}

interface BracketRound { name: string; matches: InteractiveMatch[] }

const ROUND_NAMES: Record<number, string> = { 2: 'Final', 4: 'Semifinal', 8: 'Quartas', 16: 'Oitavas', 32: '16 avos' }

// Medidas da chave: altura de cada linha de time, espaço entre jogos e o
// tamanho dos conectores. A altura de cada "fatia" dobra a cada rodada, então
// o jogo seguinte fica sempre centralizado entre os dois que o alimentam.
const ROW_H = 46
const MATCH_H = ROW_H * 2 + 1
const GAP = 20
const SLOT = MATCH_H + GAP
const CONNECTOR = 18

function parseBracketData(bracketData?: string | null): BracketResult[] {
  if (!bracketData) return []
  try { return JSON.parse(bracketData) as BracketResult[] } catch { return [] }
}

function bracketSize(teamCount: number) {
  let size = 1
  while (size < teamCount) size *= 2
  return size
}

function buildInteractiveRounds(teams: Team[], bracketData: BracketResult[]): BracketRound[] {
  const winnerMap = new Map<string, string | null>()
  for (const b of bracketData) winnerMap.set(`${b.round}_${b.matchIndex}`, b.winnerId)

  const seeded = [...teams].sort((a, b) => (a.groupNumber ?? 999) - (b.groupNumber ?? 999))
  const size = bracketSize(seeded.length)
  const rounds: BracketRound[] = []

  for (let r = 0; r < Math.log2(size); r++) {
    const matchCount = size / Math.pow(2, r + 1)
    const teamsInRound = size / Math.pow(2, r)
    const matches: InteractiveMatch[] = []
    for (let m = 0; m < matchCount; m++) {
      let team1: Team | null = null
      let team2: Team | null = null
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
    rounds.push({ name: ROUND_NAMES[teamsInRound] ?? `${r + 1}ª rodada`, matches })
  }
  return rounds
}

interface BracketPreviewProps {
  tournament: Tournament
  matchType: string
  onRefresh: () => void
  onLocalUpdate?: (t: Tournament) => void
  readOnly?: boolean
}

function BracketPreview({ tournament, matchType, onRefresh, onLocalUpdate, readOnly }: BracketPreviewProps) {
  const [savingKey, setSavingKey] = useState<string | null>(null)
  // Último jogo clicado: o vencedor "pulsa" ao entrar na próxima fase.
  const [justAdvanced, setJustAdvanced] = useState<string | null>(null)

  if (tournament.teams.length === 0) return null

  const bracketData = parseBracketData(tournament.bracketData)
  const rounds = buildInteractiveRounds(tournament.teams, bracketData)
  const totalRounds = rounds.length

  async function handleClickTeam(match: InteractiveMatch, clicked: Team) {
    if (readOnly || savingKey) return
    const newWinnerId = match.winnerId === clicked.id ? null : clicked.id
    const key = `${match.round}_${match.matchIndex}`

    // Fases seguintes que dependiam deste jogo precisam ser limpas.
    const cleared: { round: number; matchIndex: number }[] = []
    if (newWinnerId !== match.winnerId) {
      for (let r = match.round + 1; r < totalRounds; r++) {
        const mIdx = Math.floor(match.matchIndex / Math.pow(2, r - match.round))
        if (bracketData.some((b) => b.round === r && b.matchIndex === mIdx && b.winnerId)) cleared.push({ round: r, matchIndex: mIdx })
      }
    }

    // Mostra o resultado na hora, antes do servidor responder.
    const optimistic = bracketData
      .filter((b) => !(b.round === match.round && b.matchIndex === match.matchIndex))
      .map((b) => (cleared.some((c) => c.round === b.round && c.matchIndex === b.matchIndex) ? { ...b, winnerId: null } : b))
    optimistic.push({ round: match.round, matchIndex: match.matchIndex, winnerId: newWinnerId })
    let champion = tournament.champion ?? null
    if (match.round === totalRounds - 1) champion = newWinnerId ? clicked.name : null
    else if (cleared.some((c) => c.round === totalRounds - 1)) champion = null
    onLocalUpdate?.({ ...tournament, bracketData: JSON.stringify(optimistic), champion })
    if (newWinnerId) {
      setJustAdvanced(`${match.round + 1}_${Math.floor(match.matchIndex / 2)}_${newWinnerId}`)
      window.setTimeout(() => setJustAdvanced(null), 900)
    }

    setSavingKey(key)
    try {
      for (const c of cleared) {
        await tournamentsApi.saveBracketMatch(tournament.id, { ...c, winnerId: null })
      }
      const updated = await tournamentsApi.saveBracketMatch(tournament.id, {
        round: match.round,
        matchIndex: match.matchIndex,
        winnerId: newWinnerId,
      })
      if (updated && onLocalUpdate) {
        onLocalUpdate(updated)
        if (updated.champion && updated.champion !== tournament.champion) toast.success(`${updated.champion} é campeão!`, { icon: '🏆' })
      } else {
        onRefresh()
      }
    } catch {
      toast.error('Não foi possível salvar o resultado')
      onRefresh()
    } finally {
      setSavingKey(null)
    }
  }

  const champion = tournament.champion

  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-6">
      {/* Cabeçalho das rodadas */}
      <div className="flex min-w-max">
        {rounds.map((round, rIdx) => (
          <div key={rIdx} className="shrink-0 text-center text-xs font-bold italic text-fg-muted" style={{ width: 208 + (rIdx > 0 ? CONNECTOR : 0) + CONNECTOR, paddingLeft: rIdx > 0 ? CONNECTOR : 0, paddingRight: CONNECTOR }}>
            {round.name}
          </div>
        ))}
        <div className="flex shrink-0 items-center justify-center gap-1 pl-[18px] text-xs font-bold italic text-gold-500" style={{ width: 208 + CONNECTOR }}>
          <Crown size={13} /> Campeão
        </div>
      </div>

      <div className="mt-3 flex min-w-max">
        {rounds.map((round, rIdx) => (
          <div key={rIdx} className="flex shrink-0 flex-col">
            {round.matches.map((match, mIdx) => {
              const key = `${match.round}_${match.matchIndex}`
              const slotH = SLOT * Math.pow(2, rIdx)
              const isLast = rIdx === totalRounds - 1
              const decided = !!match.winnerId
              const lineColor = decided ? 'bg-orange-500' : 'bg-border'
              return (
                <div key={mIdx} className="relative flex items-center" style={{ height: slotH }}>
                  {/* conector vindo da rodada anterior */}
                  {rIdx > 0 && <span className={cn('h-[2px] shrink-0', match.team1 || match.team2 ? 'bg-orange-500/60' : 'bg-border')} style={{ width: CONNECTOR }} />}

                  <div
                    className={cn(
                      'w-52 shrink-0 overflow-hidden rounded-xl border bg-surface shadow-card transition-[opacity,box-shadow] duration-300',
                      decided ? 'border-border' : 'border-border',
                      savingKey === key && 'opacity-70',
                    )}
                  >
                    <BracketSlotCell match={match} teamSlot="team1" matchType={matchType} onClickTeam={handleClickTeam} readOnly={readOnly} justAdvanced={justAdvanced} />
                    <div className="h-px bg-divider" />
                    <BracketSlotCell match={match} teamSlot="team2" matchType={matchType} onClickTeam={handleClickTeam} readOnly={readOnly} justAdvanced={justAdvanced} />
                  </div>

                  {/* conector para o próximo jogo: traço e meia vertical até o "irmão" */}
                  <span className={cn('h-[2px] shrink-0 transition-colors duration-500', lineColor)} style={{ width: CONNECTOR }} />
                  {!isLast && (
                    <span
                      className={cn('absolute right-0 w-[2px] transition-colors duration-500', lineColor)}
                      style={mIdx % 2 === 0 ? { top: '50%', height: slotH / 2 } : { bottom: '50%', height: slotH / 2 }}
                    />
                  )}
                </div>
              )
            })}
          </div>
        ))}

        {/* Campeão */}
        <div className="flex shrink-0 items-center" style={{ height: SLOT * Math.pow(2, totalRounds - 1) }}>
          <span className={cn('h-[2px] shrink-0', champion ? 'bg-gold-400' : 'bg-border')} style={{ width: CONNECTOR }} />
          <div
            key={champion ?? 'none'}
            className={cn(
              'flex w-52 items-center gap-3 rounded-xl border-2 px-4 py-3',
              champion
                ? 'anim-pop border-gold-400 bg-gradient-to-br from-gold-100 to-surface shadow-[0_0_34px_-6px_rgba(232,185,49,0.6)] dark:from-gold-400/20'
                : 'border-dashed border-border',
            )}
          >
            <Crown size={20} className={champion ? 'shrink-0 text-gold-500' : 'shrink-0 text-fg-muted/50'} />
            {champion
              ? <p className="min-w-0 truncate text-sm font-black italic text-fg">{champion}</p>
              : <p className="text-xs text-fg-muted">A definir na final</p>}
          </div>
        </div>
      </div>

      {!readOnly && (
        <p className="mt-4 text-xs text-fg-muted">Clique em quem venceu para avançar de fase. Clique de novo para desfazer.</p>
      )}
    </div>
  )
}

function BracketSlotCell({
  match,
  teamSlot,
  matchType,
  onClickTeam,
  readOnly,
  justAdvanced,
}: {
  match: InteractiveMatch
  teamSlot: 'team1' | 'team2'
  matchType: string
  onClickTeam: (match: InteractiveMatch, team: Team) => void
  readOnly?: boolean
  justAdvanced: string | null
}) {
  const team = match[teamSlot]
  const isWinner = !!team && match.winnerId === team.id
  const isLoser = !!team && !!match.winnerId && match.winnerId !== team.id
  const arrived = !!team && justAdvanced === `${match.round}_${match.matchIndex}_${team.id}`

  if (!team) {
    return (
      <div className="flex items-center gap-2 px-3 text-xs italic text-fg-muted/60" style={{ height: ROW_H }}>
        {match.round === 0 ? 'Folga (passa direto)' : 'Aguardando vencedor'}
      </div>
    )
  }

  const players = parsePlayers(team.players)

  return (
    <button
      type="button"
      onClick={() => onClickTeam(match, team)}
      disabled={readOnly}
      title={readOnly ? undefined : isWinner ? 'Desfazer' : `Marcar ${team.name} como vencedor`}
      className={cn(
        'relative flex w-full items-center gap-2.5 px-3 text-left not-italic transition-colors duration-300',
        isWinner && 'bg-tone-green-bg/70',
        isLoser && 'opacity-40 hover:opacity-70',
        !isWinner && !isLoser && !readOnly && 'hover:bg-surface-hover',
        readOnly ? 'cursor-default' : 'cursor-pointer',
        arrived && 'anim-pop',
      )}
      style={{ height: ROW_H }}
    >
      {isWinner && <span className="absolute inset-y-0 left-0 w-[3px] bg-tone-green-solid" />}
      <Avatar name={team.name} photo={players[0]?.photo} size={26} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-[13px] font-bold', isWinner ? 'text-tone-green-fg' : 'text-fg')}>{team.name}</p>
        {matchType === 'TEAM' && players.length > 1 && (
          <p className="truncate text-[10px] text-fg-muted">{players.map(p => p.name).join(', ')}</p>
        )}
      </div>
      {isWinner && (
        <span className="anim-pop grid h-4 w-4 shrink-0 place-items-center rounded-full bg-tone-green-solid text-white">
          <Check size={10} strokeWidth={3.5} />
        </span>
      )}
    </button>
  )
}
