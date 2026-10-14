import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Plus, Shuffle, Trash2, ArrowLeft, Crown, Network, Users } from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { TeamForm } from './TeamForm'
import type { Tournament, TournamentStatus } from '../../types/tournament'
import { parsePlayers } from '../../types/tournament'
import * as tournamentsApi from '../../api/tournaments.api'
import { formatDate } from '../../utils/date'
import { TOURNAMENT_STATUS_LABELS } from '../../utils/format'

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
  DRAFT: 'Abrir Inscrições',
  OPEN: 'Iniciar Torneio',
  IN_PROGRESS: 'Finalizar Torneio',
  FINISHED: '',
  CANCELLED: '',
}

const MATCH_TYPE_LABELS: Record<string, string> = {
  INDIVIDUAL: 'Individual',
  DOUBLES: 'Duplas',
  TEAM: 'Equipes',
}

export function TournamentDetail({ tournament, onRefresh }: TournamentDetailProps) {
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
  const canSetChampion = tournament.status === 'IN_PROGRESS' || tournament.status === 'FINISHED'
  const isEditable = tournament.status !== 'FINISHED' && tournament.status !== 'CANCELLED'

  const participantLabel =
    matchType === 'INDIVIDUAL' ? 'Participantes'
    : matchType === 'DOUBLES' ? 'Duplas'
    : 'Equipes'

  const addLabel =
    matchType === 'INDIVIDUAL' ? 'Adicionar Participante'
    : matchType === 'DOUBLES' ? 'Adicionar Jogador'
    : 'Adicionar Equipe'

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
    const n = parseInt(playersPerTeam, 10)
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
      <div className="flex flex-col gap-6">

        {/* Action bar */}
        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="ghost" size="sm" onClick={() => navigate('/tournaments')}>
            <ArrowLeft size={16} /> Voltar
          </Button>
          <Badge label={TOURNAMENT_STATUS_LABELS[tournament.status]} status={tournament.status} />
          {nextStatus && (
            <Button size="sm" loading={updatingStatus} onClick={handleStatusChange}>
              {STATUS_LABELS[tournament.status]}
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" size="sm" onClick={openBracket}>
              <Network size={15} /> Exibir Chaveamento
            </Button>
          </div>
        </div>

        {/* Tournament info card */}
        <Card>
          <div className="flex flex-col sm:flex-row gap-4">
            {tournament.imageUrl && (
              <div className="w-full sm:w-40 h-32 shrink-0 rounded-lg overflow-hidden bg-surface-hover border border-border">
                <img src={tournament.imageUrl} alt={tournament.name} className="w-full h-full object-contain" />
              </div>
            )}
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div><p className="text-fg-muted text-xs">Esporte</p><p className="font-semibold text-fg">{tournament.sport}</p></div>
              <div><p className="text-fg-muted text-xs">Formato</p><p className="font-semibold text-fg">{MATCH_TYPE_LABELS[matchType]}</p></div>
              {tournament.court && (
                <div>
                  <p className="text-fg-muted text-xs">Arena</p>
                  <p className="font-semibold text-fg">{tournament.court.name}</p>
                  <p className="text-xs text-fg-muted">{tournament.court.type}</p>
                </div>
              )}
              <div>
                <p className="text-fg-muted text-xs">Período</p>
                <p className="font-semibold text-fg">{formatDate(tournament.startDate)} – {formatDate(tournament.endDate)}</p>
              </div>
              <div>
                <p className="text-fg-muted text-xs">{participantLabel}</p>
                <p className="font-semibold text-fg">{tournament.teams.length} / {tournament.maxTeams}</p>
              </div>
              {tournament.prizeInfo && (
                <div><p className="text-fg-muted text-xs">Premiação</p><p className="font-semibold text-fg">{tournament.prizeInfo}</p></div>
              )}
            </div>
          </div>
        </Card>

        {/* Champion section — auto-defined from the bracket final */}
        {canSetChampion && (
          <Card>
            <div className="flex items-center gap-3 flex-wrap">
              <Crown size={18} className="text-tone-amber-fg shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-fg">Campeão</p>
                {tournament.champion ? (
                  <p className="text-lg font-extrabold italic text-tone-amber-fg mt-0.5">{tournament.champion}</p>
                ) : (
                  <p className="text-sm text-fg-muted mt-0.5">Será definido automaticamente ao concluir o chaveamento</p>
                )}
              </div>
            </div>
          </Card>
        )}

        {/* Tabs */}
        <div className="flex gap-2 border-b border-border pb-0">
          {(['teams', 'bracket'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2.5 text-sm font-semibold italic border-b-2 -mb-px transition-colors ${
                tab === t
                  ? 'border-orange-500 text-fg'
                  : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              {t === 'teams' ? participantLabel : 'Chaveamento'}
            </button>
          ))}
        </div>

        {/* ── Tab: Participantes/Duplas/Equipes ── */}
        {tab === 'teams' && (
          <div className="flex flex-col gap-4">
            {/* Header row */}
            <div className="flex items-center gap-3 flex-wrap">
              <p className="text-sm text-fg-muted flex-1">
                {tournament.teams.length} {participantLabel.toLowerCase()} inscrito(s)
              </p>

              {/* Sortear Duplas / Equipes */}
              {isEditable && matchType === 'DOUBLES' && tournament.teams.length >= 2 && (
                <Button variant="secondary" size="sm" loading={drawingPairs} onClick={() => requestDraw('pairs')}>
                  <Shuffle size={14} /> Sortear Duplas
                </Button>
              )}
              {isEditable && matchType === 'TEAM' && tournament.teams.length >= 2 && (
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 border border-border rounded-lg overflow-hidden">
                    <span className="text-xs text-fg-muted px-2 whitespace-nowrap">
                      <Users size={12} className="inline mr-1" />p/equipe
                    </span>
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={playersPerTeam}
                      onChange={(e) => setPlayersPerTeam(e.target.value)}
                      className="w-12 py-1.5 text-sm text-center bg-surface text-fg border-l border-border outline-none focus:border-primary-500"
                    />
                  </div>
                  <Button variant="secondary" size="sm" loading={drawingPairs} onClick={() => requestDraw('teams')}>
                    <Shuffle size={14} /> Sortear Equipes
                  </Button>
                </div>
              )}

              {isEditable && (
                <Button
                  size="sm"
                  onClick={() => setTeamFormOpen(true)}
                  disabled={tournament.teams.length >= tournament.maxTeams || hasBracketDraw}
                  title={hasBracketDraw ? 'Refaça o sorteio após adicionar novos participantes' : undefined}
                >
                  <Plus size={14} /> {addLabel}
                </Button>
              )}
            </div>

            {tournament.teams.length === 0 ? (
              <p className="text-sm text-fg-muted text-center py-10">
                {matchType === 'INDIVIDUAL' ? 'Nenhum participante inscrito'
                  : matchType === 'DOUBLES' ? 'Nenhum jogador inscrito — adicione jogadores individualmente para sortear duplas'
                  : 'Nenhuma equipe inscrita'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {tournament.teams.map((team) => {
                  const players = parsePlayers(team.players)
                  const isChampion = tournament.champion === team.name
                  return (
                    <div key={team.id} className={`bg-surface border rounded-xl p-4 flex items-start justify-between gap-3 ${isChampion ? 'border-border bg-tone-amber-bg' : 'border-border'}`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          {players[0]?.photo && (
                            <img src={players[0].photo} alt={team.name} className="w-8 h-8 rounded-full object-cover border border-border shrink-0" />
                          )}
                          <p className="font-bold italic text-fg">{team.name}</p>
                          {isChampion && (
                            <span className="text-xs font-semibold italic bg-tone-amber-bg text-tone-amber-fg px-2 py-0.5 rounded-full flex items-center gap-1">
                              <Crown size={10} /> Campeão
                            </span>
                          )}
                        </div>
                        {matchType === 'TEAM' && players.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-1">
                            {players.map((p, i) => (
                              <div key={i} className="flex items-center gap-1">
                                {p.photo
                                  ? <img src={p.photo} alt={p.name} className="w-5 h-5 rounded-full object-cover border border-border" />
                                  : <div className="w-5 h-5 rounded-full bg-surface-hover flex items-center justify-center text-[9px] font-bold text-fg-muted">{p.name.charAt(0).toUpperCase()}</div>
                                }
                                <span className="text-xs text-fg-muted">{p.name}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {matchType === 'DOUBLES' && players.length === 2 && (
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {players.map((p, i) => (
                              <div key={i} className="flex items-center gap-1">
                                {p.photo
                                  ? <img src={p.photo} alt={p.name} className="w-5 h-5 rounded-full object-cover border border-border" />
                                  : <div className="w-5 h-5 rounded-full bg-surface-hover flex items-center justify-center text-[9px] font-bold text-fg-muted">{p.name.charAt(0).toUpperCase()}</div>
                                }
                                <span className="text-xs text-fg-muted">{p.name}</span>
                                {i === 0 && <span className="text-fg-muted text-xs">/</span>}
                              </div>
                            ))}
                          </div>
                        )}
                        {team.groupNumber && (
                          <span className="text-xs font-semibold italic bg-primary-soft text-primary-soft-fg px-2 py-0.5 rounded-full mt-1 inline-block">
                            Seed #{team.groupNumber}
                          </span>
                        )}
                      </div>
                      {isEditable && (
                        <button onClick={() => setRemoveTeamId(team.id)} className="p-1.5 text-fg-muted hover:text-tone-red-fg transition-colors">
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

        {/* ── Tab: Chaveamento ── */}
        {tab === 'bracket' && (
          <div className="flex flex-col gap-6">
            {/* Sortear Confronto */}
            {isEditable && (
              <div className="flex items-center gap-3">
                <Button loading={drawingBracket} onClick={() => requestDraw('bracket')}>
                  <Shuffle size={16} />
                  {hasBracketDraw ? 'Refazer Sorteio de Confrontos' : 'Sortear Confrontos'}
                </Button>
                <p className="text-sm text-fg-muted">
                  {hasBracketDraw
                    ? 'Sorteio realizado — clique para refazer'
                    : 'Sorteia aleatoriamente quem enfrenta quem na 1ª rodada'}
                </p>
              </div>
            )}

            {!hasBracketDraw ? (
              <div className="text-center py-12 text-fg-muted">
                <Network size={40} className="mx-auto mb-3 text-fg-muted" />
                <p className="text-sm">Nenhum sorteio de confrontos realizado ainda.</p>
                {isEditable && <p className="text-xs mt-1">Clique em "Sortear Confrontos" para definir os confrontos da 1ª rodada.</p>}
              </div>
            ) : (
              <>
                {/* Confrontos 1ª rodada */}
                <div className="flex flex-col gap-3">
                  <h3 className="text-base font-bold italic text-fg">Confrontos da 1ª Rodada</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {buildFirstRoundMatches(tournament.teams).map((match, i) => (
                      <div key={i} className="bg-surface border border-border rounded-xl p-4 flex flex-col gap-2">
                        <div className="text-xs font-semibold text-fg-muted uppercase tracking-wider">Jogo {i + 1}</div>
                        <MatchSlotRow team={match.team1} seed={match.seed1} matchType={matchType} />
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-px bg-surface-hover" />
                          <span className="text-xs font-bold text-fg-muted">VS</span>
                          <div className="flex-1 h-px bg-surface-hover" />
                        </div>
                        <MatchSlotRow team={match.team2} seed={match.seed2} matchType={matchType} />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Visual bracket */}
                <div className="flex flex-col gap-2">
                  <h3 className="text-base font-bold italic text-fg">Chaveamento Completo</h3>
                  <p className="text-xs text-fg-muted">Clique em um participante para avançá-lo de fase</p>
                  <BracketPreview tournament={tournament} matchType={matchType} onRefresh={onRefresh} />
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
      <div className="w-6 h-6 rounded-full bg-primary-soft flex items-center justify-center text-[10px] font-bold text-primary-soft-fg shrink-0">{seed}</div>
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
                    <div className="w-44 border border-border rounded-lg overflow-hidden bg-surface shadow-card">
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
          <div className="flex items-center justify-center gap-1 text-xs font-semibold text-tone-amber-fg uppercase tracking-wider mb-2 whitespace-nowrap"><Crown size={12} /> Campeão</div>
          <div className="w-44 border-2 border-tone-amber-solid rounded-lg px-3 py-3 bg-tone-amber-bg text-center min-h-[40px] flex items-center justify-center">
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
        isWinner ? 'bg-tone-green-bg' : isLoser ? 'opacity-50' : 'hover:bg-surface-hover'
      } cursor-pointer`}
      style={{ height: SLOT_H }}
    >
      {photo
        ? <img src={photo} alt={team.name} className="w-7 h-7 rounded-full object-cover border border-border shrink-0" />
        : <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
            isWinner ? 'bg-tone-green-bg text-tone-green-fg' : 'bg-primary-soft text-primary-soft-fg'
          }`}>{team.name.charAt(0).toUpperCase()}</div>
      }
      <div className="min-w-0 flex-1">
        <p className={`text-xs truncate ${isWinner ? 'font-extrabold text-tone-green-fg' : 'font-medium text-fg'}`}>{team.name}</p>
        {matchType === 'TEAM' && players.length > 1 && (
          <p className="text-[10px] text-fg-muted truncate">{players.map(p => p.name).join(', ')}</p>
        )}
      </div>
      {isWinner && (
        <div className="w-4 h-4 rounded-full bg-tone-green-solid flex items-center justify-center shrink-0">
          <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      )}
    </button>
  )
}
