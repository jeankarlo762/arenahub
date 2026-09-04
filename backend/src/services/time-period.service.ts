import { prisma, Db } from '../config/database'
import { timeToMinutes, minutesToTime, closingTimeToMinutes } from '../utils/date'

// Faixas de horário da arena: o dono define períodos livres (13:00–15:00,
// 13:00–14:00, ...), marca quais são horário nobre (premium), dá um valor
// próprio para cada um e, opcionalmente, um valor promocional. As faixas são
// aplicadas na disponibilidade das quadras (módulo de Quadras, agendamento
// interno e link público de agendamento).

export interface TimePeriodDTO {
  id: string
  courtId: string | null
  label: string | null
  weekdays: number[]
  startTime: string
  endTime: string
  premium: boolean
  price: number | null
  promoPrice: number | null
  promoLabel: string | null
  active: boolean
}

export interface TimePeriodInput {
  courtId?: string | null
  label?: string | null
  weekdays?: number[]
  startTime: string
  endTime: string
  premium?: boolean
  price?: number | null
  promoPrice?: number | null
  promoLabel?: string | null
  active?: boolean
}

// Linha do banco no formato mínimo que a serialização precisa — o Decimal do
// Prisma chega aqui como `unknown` e é convertido para número.
interface TimePeriodRow {
  id: string
  courtId: string | null
  label: string | null
  weekdays: string
  startTime: string
  endTime: string
  premium: boolean
  price: unknown
  promoPrice: unknown
  promoLabel: string | null
  active: boolean
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const n = Number(value)
  return isNaN(n) ? null : n
}

// weekdays é guardado como JSON ("[]" = todos os dias), mesmo padrão já usado
// por Rental.weekdays.
function parseWeekdays(raw: string): number[] {
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6)
  } catch {
    return []
  }
}

function serialize(row: TimePeriodRow): TimePeriodDTO {
  return {
    id: row.id,
    courtId: row.courtId,
    label: row.label,
    weekdays: parseWeekdays(row.weekdays),
    startTime: row.startTime,
    endTime: row.endTime,
    premium: row.premium,
    price: toNumber(row.price),
    promoPrice: toNumber(row.promoPrice),
    promoLabel: row.promoLabel,
    active: row.active,
  }
}

const ORDER_BY = [{ startTime: 'asc' as const }, { endTime: 'asc' as const }]

export async function listTimePeriods(): Promise<TimePeriodDTO[]> {
  const rows = await prisma.timePeriod.findMany({ orderBy: ORDER_BY })
  return rows.map(serialize)
}

// Usada pela disponibilidade — inclusive pelo link público, que roda sem
// contexto de tenant, por isso o tenantId vem explícito.
export async function getActivePeriods(tenantId: string | null | undefined): Promise<TimePeriodDTO[]> {
  if (!tenantId) return []
  const rows = await prisma.timePeriod.findMany({ where: { tenantId, active: true }, orderBy: ORDER_BY })
  return rows.map(serialize)
}

function toData(input: TimePeriodInput) {
  return {
    courtId: input.courtId ?? null,
    label: input.label?.trim() || null,
    weekdays: JSON.stringify(input.weekdays ?? []),
    startTime: input.startTime,
    endTime: input.endTime,
    premium: input.premium ?? false,
    price: input.price ?? null,
    promoPrice: input.promoPrice ?? null,
    promoLabel: input.promoLabel?.trim() || null,
    active: input.active ?? true,
  }
}

// A quadra informada precisa ser da própria arena — o middleware de tenant
// isola TimePeriod, mas não valida a quadra referenciada no corpo. Recebe o
// mesmo client (tx ou global) de quem chama — usar sempre `prisma` aqui
// quebraria a checagem quando a quadra foi criada mais cedo na MESMA
// transação ainda não commitada (o client global não a enxerga).
async function assertCourtOfTenant(courtId: string | null | undefined, client: Db): Promise<void> {
  if (!courtId) return
  const court = await client.court.findFirst({ where: { id: courtId, deletedAt: null }, select: { id: true } })
  if (!court) throw Object.assign(new Error('Quadra não encontrada'), { statusCode: 404 })
}

function weekdaysOverlap(a: number[], b: number[]): boolean {
  if (a.length === 0 || b.length === 0) return true // vazio = todos os dias
  return a.some((d) => b.includes(d))
}

// null = "todas as quadras", então conflita com qualquer quadra específica
// (e com outra faixa geral).
function courtScopeOverlaps(a: string | null, b: string | null): boolean {
  return a === null || b === null || a === b
}

function timeRangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  const s1 = timeToMinutes(aStart)
  const e1 = closingTimeToMinutes(aEnd)
  const s2 = timeToMinutes(bStart)
  const e2 = closingTimeToMinutes(bEnd)
  return s1 < e2 && e1 > s2
}

// Duas faixas ATIVAS que cobrem a mesma quadra (ou uma vale pra "todas"), o
// mesmo dia da semana (ou uma vale pra "todos os dias") e horários que se
// sobrepõem geram ambiguidade sobre qual preço vale — bloqueia ao salvar em
// vez de deixar o desempate por "mais específica" decidir por baixo dos panos.
// Faixa inativa nunca conflita (não está em vigor).
async function assertNoOverlap(input: TimePeriodInput, client: Db, excludeId?: string): Promise<void> {
  if (input.active === false) return
  const others = await client.timePeriod.findMany({
    where: { active: true, ...(excludeId ? { id: { not: excludeId } } : {}) },
  })
  const weekdays = input.weekdays ?? []
  const courtId = input.courtId ?? null
  for (const other of others) {
    if (!courtScopeOverlaps(courtId, other.courtId)) continue
    if (!weekdaysOverlap(weekdays, parseWeekdays(other.weekdays))) continue
    if (!timeRangesOverlap(input.startTime, input.endTime, other.startTime, other.endTime)) continue
    throw Object.assign(
      new Error(`Essa faixa conflita com "${other.label ?? `${other.startTime}–${other.endTime}`}" — desative ou ajuste uma das duas antes de salvar`),
      { statusCode: 409 },
    )
  }
}

export async function createTimePeriod(input: TimePeriodInput, client: Db = prisma): Promise<TimePeriodDTO> {
  await assertCourtOfTenant(input.courtId, client)
  await assertNoOverlap(input, client)
  const row = await client.timePeriod.create({ data: toData(input) })
  return serialize(row)
}

export async function updateTimePeriod(id: string, input: TimePeriodInput): Promise<TimePeriodDTO> {
  const existing = await prisma.timePeriod.findFirst({ where: { id }, select: { id: true } })
  if (!existing) throw Object.assign(new Error('Faixa de horário não encontrada'), { statusCode: 404 })
  await assertCourtOfTenant(input.courtId, prisma)
  await assertNoOverlap(input, prisma, id)
  const row = await prisma.timePeriod.update({ where: { id }, data: toData(input) })
  return serialize(row)
}

// Ativa/inativa a faixa sem precisar reenviar o resto dos campos — usado pelo
// botão de alternância rápida na listagem (o mesmo endpoint de update já
// checa conflito quando `active: true`).
export async function setTimePeriodActive(id: string, active: boolean): Promise<TimePeriodDTO> {
  const existing = await prisma.timePeriod.findFirst({ where: { id } })
  if (!existing) throw Object.assign(new Error('Faixa de horário não encontrada'), { statusCode: 404 })
  if (active) {
    await assertNoOverlap(
      { courtId: existing.courtId, weekdays: parseWeekdays(existing.weekdays), startTime: existing.startTime, endTime: existing.endTime, active: true },
      prisma,
      id,
    )
  }
  const row = await prisma.timePeriod.update({ where: { id }, data: { active } })
  return serialize(row)
}

export async function deleteTimePeriod(id: string): Promise<{ ok: true }> {
  const existing = await prisma.timePeriod.findFirst({ where: { id }, select: { id: true } })
  if (!existing) throw Object.assign(new Error('Faixa de horário não encontrada'), { statusCode: 404 })
  await prisma.timePeriod.delete({ where: { id } })
  return { ok: true }
}

// ─── Resolução de valor/etiqueta de um horário ─────────────────────────────

export interface SlotPricing {
  /** Valor efetivamente cobrado (o promocional, quando houver promoção). */
  price: number
  /** Valor "cheio" — exibido riscado quando há promoção. */
  basePrice: number
  premium: boolean
  promo: boolean
  promoLabel: string | null
  periodLabel: string | null
  periodId: string | null
}

function matches(
  period: TimePeriodDTO,
  courtId: string,
  dayOfWeek: number,
  startTime: string,
  endTime: string,
): boolean {
  if (!period.active) return false
  if (period.courtId && period.courtId !== courtId) return false
  if (period.weekdays.length > 0 && !period.weekdays.includes(dayOfWeek)) return false
  // period.endTime "00:00" = meia-noite (fim do dia) — o mesmo input nativo
  // de hora usado pra cadastrar a faixa não representa "24:00", então o dono
  // digita "00:00" pra dizer "até virar o dia".
  const slotStart = timeToMinutes(startTime)
  const slotEnd = timeToMinutes(endTime)
  const periodStart = timeToMinutes(period.startTime)
  const periodEnd = closingTimeToMinutes(period.endTime)
  return slotStart < periodEnd && slotEnd > periodStart
}

// Quando mais de uma faixa cobre o mesmo horário, vence a mais específica:
// faixa de uma quadra > faixa de todas as quadras; dias escolhidos > todos os
// dias; e, por fim, a faixa mais curta (a mais "pontual" das duas).
function moreSpecific(a: TimePeriodDTO, b: TimePeriodDTO): boolean {
  const score = (p: TimePeriodDTO) => (p.courtId ? 2 : 0) + (p.weekdays.length > 0 ? 1 : 0)
  if (score(a) !== score(b)) return score(a) > score(b)
  const span = (p: TimePeriodDTO) => timeToMinutes(p.endTime) - timeToMinutes(p.startTime)
  return span(a) < span(b)
}

export function resolveSlotPricing(
  periods: TimePeriodDTO[],
  court: { id: string; pricePerSlot: unknown },
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  // Preço individual por horário de início (configurado em Configurações →
  // Horários) — sobrescreve o valor único da quadra quando presente, antes
  // de qualquer faixa de horário ser considerada.
  slotOverrides?: Record<string, number>,
): SlotPricing {
  const courtPrice = slotOverrides?.[startTime] ?? toNumber(court.pricePerSlot) ?? 0

  let best: TimePeriodDTO | null = null
  for (const period of periods) {
    if (!matches(period, court.id, dayOfWeek, startTime, endTime)) continue
    if (!best || moreSpecific(period, best)) best = period
  }

  if (!best) {
    return {
      price: courtPrice,
      basePrice: courtPrice,
      premium: false,
      promo: false,
      promoLabel: null,
      periodLabel: null,
      periodId: null,
    }
  }

  // Uma faixa ativa que dá match sempre se sobrepõe ao valor padrão da
  // quadra/slotOverride — qualquer preço definido nela (cheio ou
  // promocional) vira o valor cobrado, incondicionalmente. `promo` aqui é só
  // um flag de EXIBIÇÃO (mostra o valor cheio riscado) e só liga quando o
  // promocional é de fato mais barato — não condiciona se a faixa aplica.
  const basePrice = best.price ?? courtPrice
  const hasPromo = best.promoPrice !== null
  const finalPrice = hasPromo ? (best.promoPrice as number) : basePrice
  const promo = hasPromo && (best.promoPrice as number) < basePrice

  return {
    price: finalPrice,
    basePrice,
    premium: best.premium,
    promo,
    promoLabel: promo ? best.promoLabel : null,
    periodLabel: best.label,
    periodId: best.id,
  }
}

// Valor/etiqueta de uma reserva inteira (que pode cobrir vários slots da
// quadra). Soma slot a slot para que uma reserva das 13:00 às 15:00 respeite
// uma promoção que vale só das 14:00 às 15:00.
export function resolveBookingPricing(
  periods: TimePeriodDTO[],
  court: { id: string; pricePerSlot: unknown; slotMinutes: number },
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  // Gancho opcional para o Marketing aplicar promoções por horário — o mesmo
  // ajuste que a disponibilidade mostra, para cobrar exatamente o exibido.
  adjustSlot?: (pricing: SlotPricing, slotStart: string) => SlotPricing,
  slotOverrides?: Record<string, number>,
): { totalPrice: number; premium: boolean; periodLabel: string | null } {
  const start = timeToMinutes(startTime)
  const end = timeToMinutes(endTime)
  const step = court.slotMinutes > 0 ? court.slotMinutes : 60

  let totalPrice = 0
  let premium = false
  let periodLabel: string | null = null

  for (let t = start; t < end; t += step) {
    const slotEnd = Math.min(t + step, end)
    const slotStart = minutesToTime(t)
    const base = resolveSlotPricing(periods, court, dayOfWeek, slotStart, minutesToTime(slotEnd), slotOverrides)
    const pricing = adjustSlot ? adjustSlot(base, slotStart) : base
    totalPrice += pricing.price
    if (pricing.premium) premium = true
    if (!periodLabel && pricing.periodLabel) periodLabel = pricing.periodLabel
  }

  return { totalPrice, premium, periodLabel }
}
