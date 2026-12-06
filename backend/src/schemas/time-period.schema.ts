import { z } from 'zod'
import { timeToMinutes, closingTimeToMinutes } from '../shared/lib/date'

const timeString = z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM')

export const timePeriodSchema = z
  .object({
    // null/ausente = a faixa vale para todas as quadras da arena
    courtId: z.string().min(1).nullable().optional(),
    label: z.string().max(60).nullable().optional(),
    // vazio = todos os dias da semana
    weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    startTime: timeString,
    endTime: timeString,
    premium: z.boolean().optional(),
    price: z.number().min(0, 'Valor não pode ser negativo').nullable().optional(),
    promoPrice: z.number().min(0, 'Valor promocional não pode ser negativo').nullable().optional(),
    promoLabel: z.string().max(60).nullable().optional(),
    active: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    // "00:00" no fim da faixa = meia-noite (fim do dia) — comparar em
    // minutos, nunca como string.
    if (timeToMinutes(data.startTime) >= closingTimeToMinutes(data.endTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: 'Horário final deve ser depois do inicial',
      })
    }
    // Uma promoção sem valor de referência (nem na faixa, nem informada) não
    // teria "valor anterior" para destacar — o preço da quadra é usado como
    // base nesse caso, então só barramos a promoção maior que o valor da faixa.
    if (
      data.promoPrice !== null &&
      data.promoPrice !== undefined &&
      data.price !== null &&
      data.price !== undefined &&
      data.promoPrice >= data.price
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['promoPrice'],
        message: 'Valor promocional deve ser menor que o valor do horário',
      })
    }
  })

export const timePeriodIdParamSchema = z.object({ id: z.string().min(1) })

export type TimePeriodBody = z.infer<typeof timePeriodSchema>
