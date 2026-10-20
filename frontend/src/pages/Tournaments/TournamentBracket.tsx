import { useState, useEffect, useCallback } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Maximize2, RefreshCw, Trophy, Crown, Check } from 'lucide-react'
import { Toaster } from 'react-hot-toast'
import toast from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import * as tournamentsApi from '../../api/tournaments.api'
import type { Tournament } from '../../types/tournament'
import { parsePlayers } from '../../types/tournament'
import { TOURNAMENT_STATUS_LABELS } from '../../utils/format'
import { formatDate } from '../../utils/date'

const SLOT_H = 64

const ROUND_NAMES: Record<number, string> = {
  2: 'Final',
  4: 'Semifinal',
  8: 'Quartas de Final',
  16: 'Oitavas de Final',
  32: 'Round de 32',
}

interface BracketResult {
  round: number
  matchIndex: number
  winnerId: string | null
}

interface InteractiveBracketMatch {
  team1: Tournament['teams'][0] | null
  team2: Tournament['teams'][0] | null
  winnerId: string | null
  round: number
  matchIndex: number
}

interface BracketRound {
  name: string
  matches: InteractiveBracketMatch[]
  roundIndex: number
}

function parseBracketData(bracketData?: string | null): BracketResult[] {
  if (!bracketData) return []
  try { return JSON.parse(bracketData) as BracketResult[] } catch { return [] }
}

function buildRounds(teams: Tournament['teams'], bracketData: BracketResult[]): BracketRound[] {
  const winnerMap = new Map<string, string | null>()
  for (const b of bracketData) {
    winnerMap.set(`${b.round}_${b.matchIndex}`, b.winnerId)
  }

  const seeded = [...teams].sort((a, b) => (a.groupNumber ?? 999) - (b.groupNumber ?? 999))
  let size = 1
  while (size < seeded.length) size *= 2
  const numRounds = Math.log2(size)
  const rounds: BracketRound[] = []

  for (let r = 0; r < numRounds; r++) {
    const matchCount = size / Math.pow(2, r + 1)
    const teamsInRound = size / Math.pow(2, r)
    const matches: InteractiveBracketMatch[] = []

    for (let m = 0; m < matchCount; m++) {
      let team1: Tournament['teams'][0] | null = null
      let team2: Tournament['teams'][0] | null = null

      if (r === 0) {
        team1 = seeded[m * 2] ?? null
        team2 = seeded[m * 2 + 1] ?? null
      } else {
        const w1Id = winnerMap.get(`${r - 1}_${m * 2}`) ?? null
        const w2Id = winnerMap.get(`${r - 1}_${m * 2 + 1}`) ?? null
        team1 = w1Id ? (teams.find(t => t.id === w1Id) ?? null) : null
        team2 = w2Id ? (teams.find(t => t.id === w2Id) ?? null) : null
      }

      const winnerId = winnerMap.get(`${r}_${m}`) ?? null
      matches.push({ team1, team2, winnerId, round: r, matchIndex: m })
    }

    rounds.push({ name: ROUND_NAMES[teamsInRound] ?? `Round ${r + 1}`, matches, roundIndex: r })
  }

  return rounds
}

function useNow() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

export default function TournamentBracketPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const readOnly = searchParams.get('readonly') === '1'
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [loading, setLoading] = useState(true)
  const [lastRefresh, setLastRefresh] = useState(new Date())
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const now = useNow()

  const load = useCallback(async () => {
    if (!id) return
    try {
      const data = await tournamentsApi.getTournament(id)
      setTournament(data)
      setLastRefresh(new Date())
    } catch {
      // keep old data silently
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    const timer = setInterval(load, 30_000)
    return () => clearInterval(timer)
  }, [load])

  async function handleClickTeam(match: InteractiveBracketMatch, clicked: Tournament['teams'][0]) {
    if (!id || readOnly) return
    const newWinnerId = match.winnerId === clicked.id ? null : clicked.id
    const key = `${match.round}_${match.matchIndex}`
    setSavingKey(key)
    try {
      const updated = await tournamentsApi.saveBracketMatch(id, {
        round: match.round,
        matchIndex: match.matchIndex,
        winnerId: newWinnerId,
      })
      setTournament(updated)
    } catch {
      toast.error('Erro ao salvar resultado')
    } finally {
      setSavingKey(null)
    }
  }

  function enterFullscreen() {
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen()
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
        <Spinner size="lg" className="text-[#FF5A52]" />
      </div>
    )
  }

  if (!tournament) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center text-gray-400 text-lg">
        Torneio não encontrado
      </div>
    )
  }

  const bracketData = parseBracketData(tournament.bracketData)
  const rounds = buildRounds(tournament.teams, bracketData)
  const secondsSinceRefresh = Math.floor((now.getTime() - lastRefresh.getTime()) / 1000)

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white flex flex-col relative overflow-hidden">
      <Toaster position="top-right" />

      {/* Brilho ambiente (atmosfera de transmissão) */}
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[900px] rounded-full opacity-[0.22]"
        style={{ background: 'radial-gradient(circle, #B80000 0%, rgba(184,0,0,0) 62%)' }} />
      <div className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)', backgroundSize: '44px 44px' }} />

      {/* Faixa de acento no topo */}
      <div className="h-1 shrink-0 relative z-10" style={{ background: 'linear-gradient(90deg,#8F0000,#FF3B30,#8F0000)' }} />

      {/* Header */}
      <div className="relative z-10 px-6 py-4 flex items-center justify-between gap-4 shrink-0 border-b border-white/10 bg-black/40 backdrop-blur">
        <div className="flex items-center gap-4 min-w-0">
          {tournament.imageUrl ? (
            <img src={tournament.imageUrl} alt={tournament.name} className="w-12 h-12 rounded-xl object-contain bg-white/5 border border-white/10 shrink-0" />
          ) : (
            <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 shadow-[0_0_24px_rgba(184,0,0,.5)]" style={{ background: 'linear-gradient(135deg,#B80000,#FF3B30)' }}>
              <Trophy size={24} className="text-white" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight uppercase text-white truncate leading-none">{tournament.name}</h1>
            <div className="flex items-center gap-2 flex-wrap mt-1">
              <span className="text-gray-300 text-sm font-medium">{tournament.sport}</span>
              <span className="text-gray-600">·</span>
              <span className="text-gray-400 text-sm">{formatDate(tournament.startDate)} – {formatDate(tournament.endDate)}</span>
              {tournament.court && (
                <>
                  <span className="text-gray-600">·</span>
                  <span className="text-[#FF5A52] text-sm font-semibold">{tournament.court.name}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${
            tournament.status === 'FINISHED' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40' :
            tournament.status === 'IN_PROGRESS' ? 'bg-[#B80000]/20 text-[#FF5A52] border border-[#B80000]/50' :
            'bg-white/5 text-gray-400 border border-white/10'
          }`}>
            {TOURNAMENT_STATUS_LABELS[tournament.status]}
          </span>
          <div className="flex items-center gap-1.5 text-gray-500 text-sm">
            <RefreshCw size={12} className={secondsSinceRefresh < 5 ? 'text-emerald-400 animate-spin' : ''} />
            <span>{secondsSinceRefresh}s</span>
          </div>
          <div className="text-right hidden sm:block">
            <div className="text-lg font-mono font-bold text-[#FF5A52]">
              {now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
          <button onClick={enterFullscreen} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors" title="Tela cheia">
            <Maximize2 size={18} />
          </button>
        </div>
      </div>

      {/* Faixa do campeão */}
      {tournament.champion && (
        <div className="relative z-10 px-6 py-3 flex items-center justify-center gap-3 border-b border-amber-500/30"
          style={{ background: 'linear-gradient(90deg, rgba(245,197,24,0) 0%, rgba(245,197,24,.14) 50%, rgba(245,197,24,0) 100%)' }}>
          <Crown size={26} className="text-amber-300 drop-shadow-[0_0_10px_rgba(245,197,24,.6)]" />
          <div className="text-center">
            <p className="text-[10px] text-amber-400/80 uppercase tracking-[0.25em] font-bold">Campeão</p>
            <p className="text-2xl font-black text-amber-200 uppercase tracking-tight leading-none">{tournament.champion}</p>
          </div>
          <Crown size={26} className="text-amber-300 drop-shadow-[0_0_10px_rgba(245,197,24,.6)]" />
        </div>
      )}

      {/* Bracket */}
      <div className="flex-1 overflow-auto relative z-10">
        {/* w-max + min-w-full: centraliza quando cabe e, quando a chave é mais larga que a tela, rola desde a 1ª rodada (justify-center sozinho cortava o início) */}
        <div className="min-h-full min-w-full w-max flex items-center justify-center p-6 sm:p-10">
          {tournament.teams.length === 0 ? (
            <div className="flex flex-col items-center gap-4 text-gray-500">
              <Trophy size={56} className="text-gray-700" />
              <p className="text-xl font-medium">Aguardando participantes</p>
              <p className="text-gray-600">{tournament.maxTeams} vagas disponíveis</p>
            </div>
          ) : (
            <div className="flex items-start gap-2">
              {rounds.map((round) => (
                <BracketRoundColumn
                  key={round.roundIndex}
                  round={round}
                  savingKey={savingKey}
                  onClickTeam={handleClickTeam}
                  readOnly={readOnly}
                />
              ))}

              {/* Slot do campeão — destaque */}
              <div
                className="flex flex-col shrink-0 ml-2"
                style={{ paddingTop: SLOT_H * (Math.pow(2, rounds.length) - 1) }}
              >
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-amber-300 uppercase tracking-[0.22em] mb-3 whitespace-nowrap">
                  <Crown size={13} /> Campeão
                </div>
                <div
                  className="w-56 rounded-2xl px-4 py-5 text-center min-h-[64px] flex items-center justify-center border"
                  style={{
                    background: tournament.champion ? 'linear-gradient(135deg, rgba(245,197,24,.18), rgba(184,0,0,.10))' : 'rgba(255,255,255,.03)',
                    borderColor: tournament.champion ? 'rgba(245,197,24,.55)' : 'rgba(255,255,255,.10)',
                    boxShadow: tournament.champion ? '0 0 44px rgba(245,197,24,.28)' : 'none',
                  }}
                >
                  {tournament.champion
                    ? <p className="font-black text-amber-200 text-base uppercase tracking-tight">{tournament.champion}</p>
                    : <p className="text-gray-600 text-xs italic">A definir</p>
                  }
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer / marca d'água */}
      <div className="relative z-10 px-6 py-2.5 flex items-center justify-between text-xs text-gray-500 shrink-0 border-t border-white/10 bg-black/40 backdrop-blur">
        <span className="flex items-center gap-2 font-bold tracking-tight">
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-md text-[10px] font-black italic text-white" style={{ background: 'linear-gradient(135deg,#B80000,#FF3B30)' }}>A</span>
          <span className="text-gray-300">ArenaHub</span>
          <span className="text-gray-600 font-normal">· {tournament.name}</span>
        </span>
        <span className="hidden sm:flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse inline-block" />
          Ao vivo · atualiza a cada 30s
        </span>
      </div>
    </div>
  )
}

function BracketRoundColumn({
  round,
  savingKey,
  onClickTeam,
  readOnly,
}: {
  round: BracketRound
  savingKey: string | null
  onClickTeam: (match: InteractiveBracketMatch, team: Tournament['teams'][0]) => void
  readOnly: boolean
}) {
  const paddingTop = SLOT_H * (Math.pow(2, round.roundIndex) - 1)
  const gap = 2 * SLOT_H * (Math.pow(2, round.roundIndex) - 1)

  return (
    <div className="flex flex-col shrink-0" style={{ paddingTop }}>
      <div className="flex items-center justify-center gap-2 mb-3 px-2 whitespace-nowrap">
        <span className="h-px w-4 bg-gradient-to-r from-transparent to-[#B80000]/70" />
        <span className="text-[11px] font-bold text-[#FF5A52] uppercase tracking-[0.2em]">{round.name}</span>
        <span className="h-px w-4 bg-gradient-to-l from-transparent to-[#B80000]/70" />
      </div>

      <div className="flex flex-col" style={{ gap }}>
        {round.matches.map((match, mIdx) => {
          const key = `${match.round}_${match.matchIndex}`
          const isSaving = savingKey === key
          return (
            <div key={mIdx} className="flex items-center">
              <div className={`w-56 rounded-2xl overflow-hidden border border-white/10 bg-white/[0.03] backdrop-blur-sm shadow-[0_10px_34px_rgba(0,0,0,.55)] transition-opacity ${isSaving ? 'opacity-60' : ''}`}>
                <MatchSlot match={match} teamSlot="team1" onClickTeam={onClickTeam} readOnly={readOnly} />
                <div className="border-t border-white/10" />
                <MatchSlot match={match} teamSlot="team2" onClickTeam={onClickTeam} readOnly={readOnly} />
              </div>
              {/* Conector */}
              <div className="w-5 h-[2px] shrink-0" style={{ background: 'linear-gradient(90deg, rgba(184,0,0,.7), rgba(184,0,0,0))' }} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

function MatchSlot({
  match,
  teamSlot,
  onClickTeam,
  readOnly,
}: {
  match: InteractiveBracketMatch
  teamSlot: 'team1' | 'team2'
  onClickTeam: (match: InteractiveBracketMatch, team: Tournament['teams'][0]) => void
  readOnly: boolean
}) {
  const team = match[teamSlot]
  const isWinner = !!team && match.winnerId === team.id
  const isLoser = !!team && !!match.winnerId && match.winnerId !== team.id
  const canClick = !!team && !readOnly

  // Slot pendente (fase futura, sem vencedor ainda)
  if (!team) {
    return (
      <div className="flex items-center gap-3 px-4 text-gray-600 text-xs italic" style={{ height: SLOT_H }}>
        Aguardando vencedor
      </div>
    )
  }

  const players = parsePlayers(team.players)
  const photo = players[0]?.photo

  return (
    <button
      type="button"
      onClick={() => canClick && onClickTeam(match, team)}
      disabled={!canClick}
      className={`relative w-full flex items-center gap-3 px-4 text-left transition-all ${
        isWinner
          ? 'hover:brightness-110'
          : isLoser
          ? 'opacity-35 hover:opacity-60'
          : 'hover:bg-white/[0.06]'
      } ${canClick ? 'cursor-pointer' : 'cursor-default'}`}
      style={{
        height: SLOT_H,
        ...(isWinner ? { background: 'linear-gradient(90deg, rgba(16,185,129,.22), rgba(16,185,129,.03))' } : {}),
      }}
    >
      {/* Barra de vencedor */}
      {isWinner && <span className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-400" />}

      {/* Avatar */}
      {photo ? (
        <img src={photo} alt={team.name} className={`w-9 h-9 rounded-full object-cover shrink-0 ring-2 ${isWinner ? 'ring-emerald-400/70' : 'ring-white/15'}`} />
      ) : (
        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-black shrink-0 ring-2 ${
          isWinner
            ? 'bg-emerald-500/20 ring-emerald-400/60 text-emerald-300'
            : 'ring-white/15 text-[#FF5A52]'
        }`} style={!isWinner ? { background: 'rgba(184,0,0,.18)' } : {}}>
          {team.name.charAt(0).toUpperCase()}
        </div>
      )}

      {/* Nome */}
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-bold truncate ${isWinner ? 'text-emerald-200' : 'text-white'}`}>
          {team.name}
        </p>
        {players.length > 1 && (
          <p className="text-[11px] text-gray-400 truncate">{players.map(p => p.name).join(' · ')}</p>
        )}
        {players.length === 1 && players[0].name !== team.name && (
          <p className="text-[11px] text-gray-400 truncate">{players[0].name}</p>
        )}
      </div>

      {/* Indicador de vencedor */}
      {isWinner && (
        <div className="w-5 h-5 rounded-full bg-emerald-400 flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(16,185,129,.6)]">
          <Check size={13} className="text-[#0A0A0A]" strokeWidth={3} />
        </div>
      )}
    </button>
  )
}
