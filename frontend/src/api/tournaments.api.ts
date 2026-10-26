import api from './axios'
import type { Tournament, TournamentStatus, TournamentPlayer, TournamentCoupon } from '../types/tournament'

export async function listTournaments(): Promise<Tournament[]> {
  const res = await api.get<Tournament[]>('/tournaments')
  return res.data
}

export async function getTournament(id: string): Promise<Tournament> {
  const res = await api.get<Tournament>(`/tournaments/${id}`)
  return res.data
}

export async function createTournament(data: {
  name: string
  description?: string
  sport: string
  startDate: string
  endDate: string
  matchType?: string
  maxTeams: number
  prizeInfo?: string
  courtId?: string | null
  publicSignup?: boolean
  entryFee?: number | null
}): Promise<Tournament> {
  const res = await api.post<Tournament>('/tournaments', data)
  return res.data
}

export async function updateTournament(id: string, data: Partial<Tournament>): Promise<Tournament> {
  const res = await api.put<Tournament>(`/tournaments/${id}`, data)
  return res.data
}

export async function updateTournamentStatus(id: string, status: TournamentStatus): Promise<Tournament> {
  const res = await api.patch<Tournament>(`/tournaments/${id}/status`, { status })
  return res.data
}

export async function addTeam(
  tournamentId: string,
  data: { name: string; players: TournamentPlayer[] },
) {
  const res = await api.post(`/tournaments/${tournamentId}/teams`, data)
  return res.data
}

export async function setChampion(tournamentId: string, champion: string | null): Promise<Tournament> {
  const res = await api.patch<Tournament>(`/tournaments/${tournamentId}/champion`, { champion })
  return res.data
}

export async function removeTeam(tournamentId: string, teamId: string) {
  const res = await api.delete(`/tournaments/${tournamentId}/teams/${teamId}`)
  return res.data
}

/** Randomly seeds all participants into bracket positions */
export async function performDraw(tournamentId: string): Promise<Tournament> {
  const res = await api.post<Tournament>(`/tournaments/${tournamentId}/draw`, {})
  return res.data
}

/** For DOUBLES: randomly pairs individual players into duplas */
export async function drawPairs(tournamentId: string): Promise<Tournament> {
  const res = await api.post<Tournament>(`/tournaments/${tournamentId}/draw/pairs`)
  return res.data
}

/** For TEAM: randomly groups individual players into teams of N */
export async function drawTeamGroups(tournamentId: string, playersPerTeam: number): Promise<Tournament> {
  const res = await api.post<Tournament>(`/tournaments/${tournamentId}/draw/teams`, { playersPerTeam })
  return res.data
}

/** Save a bracket match result (winnerId) */
export async function saveBracketMatch(
  tournamentId: string,
  match: { round: number; matchIndex: number; winnerId: string | null },
): Promise<Tournament> {
  const res = await api.patch<Tournament>(`/tournaments/${tournamentId}/bracket`, { match })
  return res.data
}

/** Update a team's final position */
export async function updateTeamPosition(
  tournamentId: string,
  teamId: string,
  finalPosition: number | null,
): Promise<void> {
  await api.patch(`/tournaments/${tournamentId}/teams/${teamId}/position`, { finalPosition })
}

export interface PlayerRankingEntry {
  rank: number
  name: string
  points: number
  tournaments: { tournamentName: string; position: number | null; points: number; date: string }[]
}

export async function getPlayerRanking(): Promise<PlayerRankingEntry[]> {
  const res = await api.get<PlayerRankingEntry[]>('/tournaments/ranking')
  return res.data
}

// ── Cupons do torneio (desconto em R$ só no link de inscrição) ──

export async function listCoupons(tournamentId: string): Promise<TournamentCoupon[]> {
  const res = await api.get<TournamentCoupon[]>(`/tournaments/${tournamentId}/coupons`)
  return res.data
}

export async function createCoupon(
  tournamentId: string,
  data: { code: string; amount: number; maxUses?: number | null; expiresAt?: string | null },
): Promise<TournamentCoupon> {
  const res = await api.post<TournamentCoupon>(`/tournaments/${tournamentId}/coupons`, data)
  return res.data
}

export async function setCouponActive(tournamentId: string, couponId: string, active: boolean): Promise<TournamentCoupon> {
  const res = await api.patch<TournamentCoupon>(`/tournaments/${tournamentId}/coupons/${couponId}`, { active })
  return res.data
}

export async function deleteCoupon(tournamentId: string, couponId: string): Promise<void> {
  await api.delete(`/tournaments/${tournamentId}/coupons/${couponId}`)
}
