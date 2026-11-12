import { prisma, Db } from '../shared/config/database'
import { timeToMinutes, minutesToTime, closingTimeToMinutes } from '../shared/lib/date'
import { ShiftDTO, findShiftForTime, nextShiftBoundaryAfter, SHIFT_PROMO_SLOT_COUNT } from './shift.service'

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
// Sem chamadores — Faixas de horário foram removidas da experiência (só
// Turnos, ver shift.service.ts). Mantida (junto com o resto do CRUD/schema)
// só pra não apagar dados de arenas que já tinham faixas configuradas.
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
  /** Turno (Manhã/Tarde/Noite) em que este horário cai, se algum estiver
   *  configurado e ativo — usado pra agrupar a grade de horários e pra o
   *  front decidir quando a promoção do turno passa a valer (2+ selecionados). */
  shiftKey: string | null
  shiftName: string | null
  shiftPromoPrice: number | null
  shiftPromoLabel: string | null
}

// A faixa só se aplica quando o intervalo pedido bate EXATAMENTE com o dela
// (mesmo início e fim) — não quando só se sobrepõe. Isso é o que garante que
// o preço de um horário individual (ex.: 19:00–19:30) nunca seja substituído
// por uma faixa mais larga (ex.: 19:00–21:00): só bate quando o cliente pede
// o intervalo inteiro da faixa de uma vez. Duas faixas ATIVAS nunca se
// sobrepõem no mesmo escopo de quadra/dia (ver assertNoOverlap), então no
// máximo uma pode bater exatamente com um intervalo pedido.
export function findExactPeriod(
  periods: TimePeriodDTO[],
  courtId: string,
  dayOfWeek: number,
  startTime: string,
  endTime: string,
): TimePeriodDTO | null {
  const start = timeToMinutes(startTime)
  // "00:00" no fim = meia-noite (fim do dia) — mesma convenção usada no
  // cadastro da faixa e no horário de funcionamento.
  const end = closingTimeToMinutes(endTime)
  return (
    periods.find((period) => {
      if (!period.active) return false
      if (period.courtId && period.courtId !== courtId) return false
      if (period.weekdays.length > 0 && !period.weekdays.includes(dayOfWeek)) return false
      return timeToMinutes(period.startTime) === start && closingTimeToMinutes(period.endTime) === end
    }) ?? null
  )
}

// Preço de um único horário mostrado na grade de disponibilidade. Uma faixa
// só entra aqui se cobrir EXATAMENTE esse horário (mesma duração) — uma
// faixa mais larga (ex.: 19:00–21:00 sobre horários de 30min) não aparece
// nos cards individuais; ela só vale quando o cliente seleciona o intervalo
// inteiro de uma vez (ver resolveBookingPricing).
export function resolveSlotPricing(
  periods: TimePeriodDTO[],
  court: { id: string; pricePerSlot: unknown },
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  // Preço individual por horário de início (configurado em Configurações →
  // Horários) — sobrescreve o valor único da quadra quando presente.
  slotOverrides?: Record<string, number>,
  // Turno (Manhã/Tarde/Noite) em que este horário cai, se algum. Preenche o
  // preço-base do turno como camada entre o valor da quadra e a Faixa (mais
  // específica) — a promoção do turno em si é decidida por quem chama (só
  // prevalece com 2+ horários selecionados dentro do turno), por isso não é
  // aplicada aqui.
  shift?: ShiftDTO | null,
): SlotPricing {
  const courtPrice = slotOverrides?.[startTime] ?? shift?.price ?? toNumber(court.pricePerSlot) ?? 0
  const period = findExactPeriod(periods, court.id, dayOfWeek, startTime, endTime)
  const shiftInfo = { shiftKey: shift?.key ?? null, shiftName: shift?.name ?? null, shiftPromoPrice: shift?.promoPrice ?? null, shiftPromoLabel: shift?.promoLabel ?? null }

  if (!period) {
    return {
      price: courtPrice,
      basePrice: courtPrice,
      premium: shift?.premium ?? false,
      promo: false,
      promoLabel: null,
      periodLabel: null,
      periodId: null,
      ...shiftInfo,
    }
  }

  // `promo` aqui é só um flag de EXIBIÇÃO (mostra o valor cheio riscado) e só
  // liga quando o promocional é de fato mais barato.
  const basePrice = period.price ?? courtPrice
  const hasPromo = period.promoPrice !== null
  const finalPrice = hasPromo ? (period.promoPrice as number) : basePrice
  const promo = hasPromo && (period.promoPrice as number) < basePrice

  return {
    price: finalPrice,
    basePrice,
    premium: period.premium,
    promo,
    promoLabel: promo ? period.promoLabel : null,
    periodLabel: period.label,
    periodId: period.id,
    // Faixa (mais específica) já decidiu o preço — o turno não se aplica mais
    // a este horário, mas o cliente não deixou de estar "dentro" dele; como a
    // Faixa já resolveu o preço por completo, não expomos a promoção do turno
    // aqui pra não conflitar com o que já foi decidido.
    shiftKey: null,
    shiftName: null,
    shiftPromoPrice: null,
    shiftPromoLabel: null,
  }
}

// Aplica a promoção do turno quando a quantidade de horários selecionados
// dentro dele bate EXATAMENTE a quantidade exigida (2) — chamada por quem já
// sabe a seleção inteira (disponibilidade não sabe; a reserva pública, que é
// um intervalo fechado, sabe). Não faz nada se a Faixa já resolveu o preço
// (shiftKey null).
//
// `shiftPromoPrice` é o valor TOTAL do combo (ex.: R$150 pelas 2 horas), não
// o preço de cada horário — por isso divide por SHIFT_PROMO_SLOT_COUNT antes
// de aplicar a este slot; somando os `price` de todos os slots do combo dá
// de volta exatamente o valor configurado. Comparar o total com o preço de
// UM horário (em vez de 2) rejeitaria até combos com desconto de verdade.
export function applyShiftPromo(pricing: SlotPricing, countInShift: number): SlotPricing {
  if (!pricing.shiftKey || pricing.shiftPromoPrice === null) return pricing
  if (countInShift !== SHIFT_PROMO_SLOT_COUNT) return pricing
  if (pricing.shiftPromoPrice >= pricing.price * SHIFT_PROMO_SLOT_COUNT) return pricing
  return {
    ...pricing,
    price: pricing.shiftPromoPrice / SHIFT_PROMO_SLOT_COUNT,
    promo: true,
    promoLabel: pricing.shiftPromoLabel,
  }
}

// Valor/etiqueta de uma reserva inteira (que pode cobrir vários slots da
// quadra). Por padrão soma slot a slot — cada horário com seu próprio preço.
// Exceção: se a reserva pedida cobre EXATAMENTE o intervalo de uma faixa
// ativa, o valor da faixa (ou o promocional) vale como preço fechado da
// reserva inteira, substituindo a soma — a faixa é um pacote fechado do
// bloco, não um desconto por horário.
export function resolveBookingPricing(
  periods: TimePeriodDTO[],
  court: { id: string; pricePerSlot: unknown; slotMinutes: number },
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  // Gancho opcional para o Marketing aplicar promoções por horário — o mesmo
  // ajuste que a disponibilidade mostra, para cobrar exatamente o exibido.
  // Não se aplica quando uma faixa bate exatamente (ver acima).
  adjustSlot?: (pricing: SlotPricing, slotStart: string) => SlotPricing,
  slotOverrides?: Record<string, number>,
  // Turnos ativos (Manhã/Tarde/Noite) — a promoção de cada um só prevalece
  // quando a reserva cobre 2+ horários dentro dele (ver applyShiftPromo).
  shifts?: ShiftDTO[],
  // Quando informado, substitui a contagem por turno calculada aqui dentro —
  // usado pelo envio em lote do link público, onde cada horário vira uma
  // reserva independente (uma chamada por item) mas a contagem precisa
  // considerar TODOS os horários do mesmo envio, não só o desta chamada.
  // Pode ser um número (vale pra todos os horários desta reserva) ou um mapa
  // por chave de turno — o lote usa o mapa porque um item pode juntar
  // horários seguidos (ex.: 10:00–12:00) que caem em turnos diferentes.
  shiftCountOverride?: number | Record<string, number>,
): { totalPrice: number; premium: boolean; periodLabel: string | null } {
  const start = timeToMinutes(startTime)
  const end = timeToMinutes(endTime)
  const step = court.slotMinutes > 0 ? court.slotMinutes : 60

  // Pré-passo: quantos horários desta reserva caem em cada turno, pra saber
  // se a promoção de cada um prevalece (mínimo de 2 dentro do MESMO turno).
  const countByShiftKey = new Map<string, number>()
  if (shiftCountOverride === undefined && shifts && shifts.length > 0) {
    for (let t = start; t < end; t += step) {
      const shift = findShiftForTime(shifts, minutesToTime(t))
      if (shift) countByShiftKey.set(shift.key, (countByShiftKey.get(shift.key) ?? 0) + 1)
    }
  }

  let totalPrice = 0
  let premium = false
  let periodLabel: string | null = null

  // Cobrança PROPORCIONAL ao tempo: o preço de um horário vale pela duração
  // padrão da quadra (`step`), e cada trecho paga a fração que ocupa dela —
  // uma reserva de 1h30 numa quadra de 1h a R$100 sai R$150 (o "adicional de
  // 30 min" = R$50), não 2 horas cheias. O trecho também é cortado na borda
  // de faixa/turno: 17:30–18:30 paga 30 min da Tarde + 30 min do Horário
  // nobre, cada um com o preço da sua faixa.
  let t = start
  while (t < end) {
    const slotStart = minutesToTime(t)
    let segmentEnd = Math.min(t + step, end)
    if (shifts && shifts.length > 0) {
      const boundary = nextShiftBoundaryAfter(shifts, t)
      if (boundary !== null && boundary < segmentEnd) segmentEnd = boundary
    }
    const shift = shifts ? findShiftForTime(shifts, slotStart) : null
    const base = resolveSlotPricing(periods, court, dayOfWeek, slotStart, minutesToTime(Math.min(t + step, end)), slotOverrides, shift)
    const count = typeof shiftCountOverride === 'number'
      ? shiftCountOverride
      : shiftCountOverride
        ? (shift ? shiftCountOverride[shift.key] ?? 0 : 0)
        : (shift ? countByShiftKey.get(shift.key) ?? 0 : 0)
    const withShiftPromo = applyShiftPromo(base, count)
    const pricing = adjustSlot ? adjustSlot(withShiftPromo, slotStart) : withShiftPromo
    totalPrice += pricing.price * ((segmentEnd - t) / step)
    if (pricing.premium) premium = true
    if (!periodLabel && pricing.periodLabel) periodLabel = pricing.periodLabel
    t = segmentEnd
  }
  totalPrice = Math.round(totalPrice * 100) / 100

  const exactPeriod = findExactPeriod(periods, court.id, dayOfWeek, startTime, endTime)
  if (exactPeriod) {
    const basePrice = exactPeriod.price ?? totalPrice
    const hasPromo = exactPeriod.promoPrice !== null
    return {
      totalPrice: hasPromo ? (exactPeriod.promoPrice as number) : basePrice,
      premium: exactPeriod.premium,
      periodLabel: exactPeriod.label,
    }
  }

  return { totalPrice, premium, periodLabel }
}
