import { z } from 'zod'
import { paginationParamsSchema } from '../shared/http/pagination'

const createTournamentBase = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  description: z.string().optional(),
  sport: z.string().min(1, 'Esporte obrigatório'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD'),
  matchType: z.enum(['INDIVIDUAL', 'DOUBLES', 'TEAM']).default('TEAM'),
  maxTeams: z.number().int().positive('Máximo de equipes deve ser positivo'),
  prizeInfo: z.string().optional(),
  imageUrl: z.string().optional(),
  courtId: z.string().optional().nullable(),
  pointsFirst: z.number().int().min(0).optional(),
  pointsSecond: z.number().int().min(0).optional(),
  pointsThird: z.number().int().min(0).optional(),
  // Inscrição pelo link público e valor da inscrição (pago na arena).
  publicSignup: z.boolean().optional(),
  entryFee: z.number().min(0, 'Valor inválido').nullable().optional(),
})

export const createTournamentSchema = createTournamentBase.refine(
  (d) => d.startDate <= d.endDate,
  { message: 'Data de início deve ser anterior ou igual à data de término', path: ['endDate'] },
)

export const bracketMatchSchema = z.object({
  round: z.number().int().min(0),
  matchIndex: z.number().int().min(0),
  winnerId: z.string().nullable(),
})

export const saveBracketSchema = z.object({
  match: bracketMatchSchema,
})

export const updateTeamPositionSchema = z.object({
  finalPosition: z.number().int().min(1).nullable(),
})

export const updateTournamentSchema = createTournamentBase.partial()

export const tournamentFiltersSchema = paginationParamsSchema

export const tournamentStatusSchema = z.object({
  status: z.enum(['DRAFT', 'OPEN', 'IN_PROGRESS', 'FINISHED', 'CANCELLED']),
})

export const addTeamSchema = z.object({
  name: z.string().min(1, 'Nome da equipe obrigatório'),
  players: z.array(
    z.object({
      name: z.string().min(1),
      photo: z.string().optional(),
    }),
  ).min(1, 'Pelo menos um jogador'),
})

export const setChampionSchema = z.object({
  champion: z.string().nullable(),
})

export const drawSchema = z.object({
  numGroups: z.number().int().positive().optional(),
})

export const drawTeamGroupsSchema = z.object({
  playersPerTeam: z.number().int().min(2).default(5),
})

const money = z.number({ invalid_type_error: 'Informe o valor' }).positive('O desconto deve ser maior que zero')

export const tournamentCouponSchema = z.object({
  code: z.string().trim().min(2, 'Código muito curto').max(30).regex(/^[A-Za-z0-9_-]+$/, 'Use só letras, números, - ou _').transform((v) => v.toUpperCase()),
  amount: money,
  maxUses: z.number().int().positive().nullable().optional(),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida').nullable().optional(),
  active: z.boolean().default(true),
})

export const tournamentCouponUpdateSchema = z.object({ active: z.boolean() })

export type TournamentCouponInput = z.infer<typeof tournamentCouponSchema>

export type CreateTournamentInput = z.infer<typeof createTournamentSchema>
export type UpdateTournamentInput = z.infer<typeof updateTournamentSchema>
export type TournamentFilters = z.infer<typeof tournamentFiltersSchema>
export type AddTeamInput = z.infer<typeof addTeamSchema>
export type DrawInput = z.infer<typeof drawSchema>
export type SetChampionInput = z.infer<typeof setChampionSchema>
export type DrawTeamGroupsInput = z.infer<typeof drawTeamGroupsSchema>
export type SaveBracketInput = z.infer<typeof saveBracketSchema>
export type UpdateTeamPositionInput = z.infer<typeof updateTeamPositionSchema>
