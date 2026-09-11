import { FastifyRequest, FastifyReply } from 'fastify'
import * as settingsService from '../services/settings.service'
import * as businessHoursService from '../services/business-hours.service'
import * as timePeriodService from '../services/time-period.service'
import * as featureFlagsService from '../services/feature-flags.service'
import { FEATURE_FLAG_KEYS } from '../services/feature-flags.service'
import { timePeriodSchema, timePeriodIdParamSchema } from '../schemas/time-period.schema'
import { timeToMinutes, closingTimeToMinutes } from '../utils/date'
import { z } from 'zod'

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
