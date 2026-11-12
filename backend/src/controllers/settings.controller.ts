import { FastifyRequest, FastifyReply } from 'fastify'
import * as settingsService from '../services/settings.service'
import * as businessHoursService from '../services/business-hours.service'
import * as timePeriodService from '../services/time-period.service'
import * as featureFlagsService from '../services/feature-flags.service'
import { FEATURE_FLAG_KEYS } from '../services/feature-flags.service'
import * as shiftService from '../services/shift.service'
import { SHIFT_PROMO_SLOT_COUNT } from '../services/shift.service'
import { timePeriodSchema, timePeriodIdParamSchema } from '../schemas/time-period.schema'
import { timeToMinutes, closingTimeToMinutes } from '../shared/lib/date'
import { z } from 'zod'
import { resetTenantData } from '../services/tenant.service'

const paymentMethodParamSchema = z.object({
  method: z.enum(settingsService.PAYMENT_METHODS, { errorMap: () => ({ message: 'Método de pagamento inválido' }) }),
})

const businessHoursSchema = z.object({
  hours: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        openTime: z.string().regex(/^\d{2}:\d{2}$/),
        closeTime: z.string().regex(/^\d{2}:\d{2}$/),
        active: z.boolean(),
        bufferMinutes: z.number().int().min(0).max(120).default(0),
      }),
    )
    .length(7)
    .superRefine((hours, ctx) => {
      const seen = new Set<number>()
      hours.forEach((h, i) => {
        if (seen.has(h.dayOfWeek)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [i, 'dayOfWeek'],
            message: `Dia da semana ${h.dayOfWeek} informado mais de uma vez`,
          })
        }
        seen.add(h.dayOfWeek)
        // "00:00" no fechamento significa meia-noite (fim do dia), não o
        // início — por isso a comparação é em minutos com essa regra, nunca
        // por string direto.
        if (h.active && timeToMinutes(h.openTime) >= closingTimeToMinutes(h.closeTime)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [i, 'closeTime'],
            message: `Horário de fechamento deve ser depois do horário de abertura (dia da semana ${h.dayOfWeek})`,
          })
        }
      })
      for (let d = 0; d <= 6; d++) {
        if (!seen.has(d)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [],
            message: `Faltando configuração para o dia da semana ${d}`,
          })
        }
      }
    }),
})

const featureFlagsSchema = z.object(
  Object.fromEntries(FEATURE_FLAG_KEYS.map((k) => [k, z.boolean().optional()])),
) as z.ZodType<Partial<Record<(typeof FEATURE_FLAG_KEYS)[number], boolean>>>

const shiftItemSchema = z.object({
  name: z.string().min(1, 'Nome do turno obrigatório').max(40),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  active: z.boolean(),
  premium: z.boolean().default(false),
  price: z.number().min(0).nullable().optional().transform((v) => v ?? null),
  promoPrice: z.number().min(0).nullable().optional().transform((v) => v ?? null),
  promoLabel: z.string().max(60).nullable().optional().transform((v) => v ?? null),
  bufferMinutes: z.number().int().min(0).max(120).default(0),
}).refine((s) => timeToMinutes(s.startTime) < closingTimeToMinutes(s.endTime), {
  message: 'Horário final deve ser depois do inicial',
  path: ['endTime'],
}).refine((s) => s.promoPrice === null || s.price === null || s.promoPrice < s.price * SHIFT_PROMO_SLOT_COUNT, {
  // Promoção vale pro combo de SHIFT_PROMO_SLOT_COUNT horários do turno (ver
  // shift.service.ts) — comparar com o preço de 1 horário só rejeitava até
  // combos com desconto de verdade.
  message: `Valor promocional deve ser menor que o valor do turno x ${SHIFT_PROMO_SLOT_COUNT}`,
  path: ['promoPrice'],
})

const shiftKeyParamSchema = z.object({ key: z.string().min(1) })

const feeSchema = z.object({ feePercent: z.number().min(0).max(100) })
const slugSchema = z.object({ slug: z.string().min(3).max(60).regex(/^[a-z0-9-]+$/, 'Apenas letras minúsculas, números e hífen').optional() })

export async function getBookingSlug(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await settingsService.getBookingSlug())
}

export async function setBookingSlug(request: FastifyRequest, reply: FastifyReply) {
  const { slug } = slugSchema.parse(request.body ?? {})
  return reply.send(await settingsService.setBookingSlug(slug))
}

export async function getBusinessHours(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await businessHoursService.getBusinessHours())
}

export async function setBusinessHours(request: FastifyRequest, reply: FastifyReply) {
  const { hours } = businessHoursSchema.parse(request.body)
  return reply.send(await businessHoursService.setBusinessHours(hours))
}

// ─── Faixas de horário (horário nobre / valor / promoção) ──────────────────

export async function listTimePeriods(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await timePeriodService.listTimePeriods())
}

export async function createTimePeriod(request: FastifyRequest, reply: FastifyReply) {
  const body = timePeriodSchema.parse(request.body)
  return reply.status(201).send(await timePeriodService.createTimePeriod(body))
}

export async function updateTimePeriod(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const { id } = timePeriodIdParamSchema.parse(request.params)
  const body = timePeriodSchema.parse(request.body)
  return reply.send(await timePeriodService.updateTimePeriod(id, body))
}

export async function deleteTimePeriod(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const { id } = timePeriodIdParamSchema.parse(request.params)
  return reply.send(await timePeriodService.deleteTimePeriod(id))
}

export async function setTimePeriodActive(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const { id } = timePeriodIdParamSchema.parse(request.params)
  const { active } = z.object({ active: z.boolean() }).parse(request.body)
  return reply.send(await timePeriodService.setTimePeriodActive(id, active))
}

// ─── Turnos ─────────────────────────────────────────────────────────────────

export async function getShifts(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await shiftService.getShifts())
}

export async function createShift(request: FastifyRequest, reply: FastifyReply) {
  const input = shiftItemSchema.parse(request.body)
  return reply.status(201).send(await shiftService.createShift(input))
}

export async function updateShift(request: FastifyRequest, reply: FastifyReply) {
  const { key } = shiftKeyParamSchema.parse(request.params)
  const input = shiftItemSchema.parse(request.body)
  return reply.send(await shiftService.updateShift(key, input))
}

export async function deleteShift(request: FastifyRequest, reply: FastifyReply) {
  const { key } = shiftKeyParamSchema.parse(request.params)
  await shiftService.deleteShift(key)
  return reply.status(204).send()
}

// ─── Configurações Gerais (feature flags por módulo) ───────────────────────

export async function getFeatureFlags(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await featureFlagsService.getFeatureFlags())
}

export async function setFeatureFlags(request: FastifyRequest, reply: FastifyReply) {
  const flags = featureFlagsSchema.parse(request.body)
  return reply.send(await featureFlagsService.setFeatureFlags(flags))
}

export async function getPaymentFees(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await settingsService.getPaymentFees())
}

export async function upsertPaymentFee(
  request: FastifyRequest<{ Params: { method: string } }>,
  reply: FastifyReply,
) {
  const { method } = paymentMethodParamSchema.parse(request.params)
  const { feePercent } = feeSchema.parse(request.body)
  return reply.send(await settingsService.upsertPaymentFee(method, feePercent))
}

const resetSystemSchema = z.object({
  confirm: z.literal('RESETAR', { errorMap: () => ({ message: 'Digite RESETAR para confirmar' }) }),
})

// RESET SYSTEM — só o admin da própria arena; exige a palavra de confirmação no corpo.
export async function resetSystem(request: FastifyRequest, reply: FastifyReply) {
  resetSystemSchema.parse(request.body)
  const tenantId = request.user.tenantId
  if (!tenantId) {
    return reply.status(403).send({ error: true, message: 'Rota exclusiva de usuários vinculados a uma arena', code: 'FORBIDDEN' })
  }
  await resetTenantData(tenantId)
  return reply.send({ ok: true })
}
