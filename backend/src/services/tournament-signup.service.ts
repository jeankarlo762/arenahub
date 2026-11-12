import { prisma } from '../shared/config/database'
import { dispatchWhatsApp, money } from './whatsapp-messages.service'

// Inscrição em torneio pelo link público (/torneio/:slug/:id). Sem pagamento
// online: o valor (com o cupom, se houver) é pago na arena. O formulário
// segue a modalidade do torneio e respeita o limite de vagas (maxTeams).

const err = (message: string, statusCode: number) => Object.assign(new Error(message), { statusCode })

export type MatchType = 'INDIVIDUAL' | 'DOUBLES' | 'TEAM'

export interface SignupCoupon {
  amount: number
  active: boolean
  expiresAt: Date | null
  maxUses: number | null
  usedCount: number
}

// Desconto do cupom (em reais) sobre o valor da inscrição. Lança com a
// mensagem que o cliente vê quando o cupom não vale.
export function couponDiscount(fee: number, coupon: SignupCoupon | null, now = new Date()): number {
  if (!coupon || !coupon.active) throw err('Cupom inválido', 400)
  if (coupon.expiresAt && coupon.expiresAt.getTime() < now.getTime()) throw err('Este cupom expirou', 400)
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) throw err('Este cupom já atingiu o limite de usos', 400)
  if (fee <= 0) throw err('Este torneio não tem valor de inscrição', 400)
  return Math.min(coupon.amount, fee)
}

// Valida os jogadores conforme a modalidade e devolve o nome da inscrição.
export function signupEntry(matchType: MatchType, teamName: string | undefined, players: string[]): { name: string; players: string[] } {
  const clean = players.map((p) => p.trim()).filter(Boolean)
  if (matchType === 'INDIVIDUAL') {
    if (clean.length !== 1) throw err('Informe o nome do participante', 400)
    return { name: clean[0], players: clean }
  }
  if (matchType === 'DOUBLES') {
    if (clean.length !== 2) throw err('Informe os dois jogadores da dupla', 400)
    return { name: `${clean[0]} / ${clean[1]}`, players: clean }
  }
  if (!teamName?.trim()) throw err('Informe o nome da equipe', 400)
  if (clean.length === 0) throw err('Informe pelo menos um jogador', 400)
  return { name: teamName.trim(), players: clean }
}

async function findTournament(slug: string, id: string) {
  const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, name: true, active: true } })
  if (!tenant || !tenant.active) throw err('Não encontrado', 404)
  const tournament = await prisma.tournament.findFirst({
    where: { id, tenantId: tenant.id },
    include: { court: { select: { name: true } }, _count: { select: { teams: true } } },
  })
  if (!tournament || !tournament.publicSignup) throw err('Inscrições não disponíveis para este torneio', 404)
  return { tenant, tournament }
}

function isOpen(status: string) {
  return status === 'OPEN'
}

export async function getPublicTournament(slug: string, id: string) {
  const { tenant, tournament } = await findTournament(slug, id)
  const spotsLeft = Math.max(0, tournament.maxTeams - tournament._count.teams)
  return {
    id: tournament.id,
    arena: tenant.name,
    name: tournament.name,
    description: tournament.description,
    sport: tournament.sport,
    startDate: tournament.startDate.toISOString().slice(0, 10),
    endDate: tournament.endDate.toISOString().slice(0, 10),
    matchType: tournament.matchType as MatchType,
    maxTeams: tournament.maxTeams,
    spotsLeft,
    entryFee: tournament.entryFee !== null ? Number(tournament.entryFee) : null,
    prizeInfo: tournament.prizeInfo,
    imageUrl: tournament.imageUrl,
    courtName: tournament.court?.name ?? null,
    open: isOpen(tournament.status) && spotsLeft > 0,
    status: tournament.status,
  }
}

export async function previewCoupon(slug: string, id: string, code: string) {
  const { tournament } = await findTournament(slug, id)
  const fee = Number(tournament.entryFee ?? 0)
  const coupon = await prisma.tournamentCoupon.findFirst({ where: { tournamentId: tournament.id, code: code.trim().toUpperCase() } })
  const discount = couponDiscount(fee, coupon ? { ...coupon, amount: Number(coupon.amount) } : null)
  return { code: coupon!.code, discount, totalBefore: fee, totalAfter: Math.max(0, fee - discount) }
}

export interface PublicSignupInput {
  teamName?: string
  players: string[]
  contactName: string
  contactPhone: string
  couponCode?: string
}

export async function signup(slug: string, id: string, input: PublicSignupInput) {
  const { tenant, tournament } = await findTournament(slug, id)
  if (!isOpen(tournament.status)) throw err('As inscrições deste torneio estão fechadas', 409)
  const entry = signupEntry(tournament.matchType as MatchType, input.teamName, input.players)
  const fee = Number(tournament.entryFee ?? 0)
  const code = input.couponCode?.trim().toUpperCase() || null

  const result = await prisma.$transaction(async (tx) => {
    // Uma inscrição por vez por torneio: o limite de vagas não estoura.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`tournament-signup:${tournament.id}`}))`
    const count = await tx.tournamentTeam.count({ where: { tournamentId: tournament.id } })
    if (count >= tournament.maxTeams) throw err('As vagas deste torneio acabaram', 409)

    let discount = 0
    if (code) {
      const coupon = await tx.tournamentCoupon.findFirst({ where: { tournamentId: tournament.id, code } })
      discount = couponDiscount(fee, coupon ? { ...coupon, amount: Number(coupon.amount) } : null)
      await tx.tournamentCoupon.update({ where: { id: coupon!.id }, data: { usedCount: { increment: 1 } } })
    }

    const team = await tx.tournamentTeam.create({
      data: {
        tenantId: tenant.id,
        ...(tournament.unitId ? { unitId: tournament.unitId } : {}),
        tournamentId: tournament.id,
        name: entry.name,
        players: JSON.stringify(entry.players.map((name) => ({ name }))),
        source: 'PUBLIC',
        contactName: input.contactName.trim(),
        contactPhone: input.contactPhone,
        fee: fee > 0 ? fee - discount : null,
        discount: discount > 0 ? discount : null,
        couponCode: discount > 0 ? code : null,
      },
    })
    return { team, discount }
  })

  const total = Math.max(0, fee - result.discount)
  const [y, m, d] = tournament.startDate.toISOString().slice(0, 10).split('-')
  void dispatchWhatsApp(tenant.id, 'TOURNAMENT_SIGNUP', input.contactPhone, {
    nome: input.contactName.trim(),
    telefone: input.contactPhone,
    arena: tenant.name,
    torneio: tournament.name,
    data: `${d}/${m}/${y}`,
    equipe: entry.name,
    jogadores: entry.players.join(', '),
    total: money(total),
    desconto: money(result.discount),
  })

  return { id: result.team.id, name: entry.name, fee: fee > 0 ? fee : null, discount: result.discount, total }
}
