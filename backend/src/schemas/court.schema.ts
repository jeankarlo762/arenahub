import { z } from 'zod'
import { paginationParamsSchema } from '../shared/http/pagination'
import { timeToMinutes, closingTimeToMinutes } from '../shared/lib/date'

export const createCourtSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  type: z.string().min(1, 'Tipo obrigatório'),
  description: z.string().optional(),
  capacity: z.number().int().positive('Capacidade deve ser positiva').optional().nullable(),
  pricePerSlot: z.number().min(0, 'Preço deve ser >= 0').default(0),
  slotMinutes: z.number().int().positive('Duração deve ser positiva').default(60),
  // Passo entre os horários mostrados (ex.: 30 = a cada meia hora). Vazio/null
  // = mesmo que a duração (slotMinutes) — comportamento de sempre.
  slotInterval: z.number().int().positive('Intervalo deve ser positivo').optional().nullable(),
  imageUrl: z.string().url().optional().or(z.literal('')),
})

export const updateCourtSchema = createCourtSchema.partial().extend({
  active: z.boolean().optional(),
  // Quais turnos esta quadra atende — [] = todos os turnos ativos do tenant,
  // sem restrição (comportamento padrão). Vem como array de keys de turno
  // (geradas por turno, não um enum fixo), guardado como JSON.
  enabledShiftKeys: z.array(z.string().min(1)).optional().transform((v) => (v ? JSON.stringify(v) : undefined)),
  // Dias da semana em que esta quadra funciona — [] = todos os dias, sem
  // restrição. Vem como array (0=Dom..6=Sáb), guardado como JSON.
  enabledWeekdays: z.array(z.number().int().min(0).max(6)).optional().transform((v) => (v ? JSON.stringify(v) : undefined)),
})

export const scheduleItemSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  openTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  closeTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  active: z.boolean().default(true),
// "00:00" no fechamento = meia-noite (fim do dia) — comparar em minutos,
// nunca como string, senão "00:00" nunca passaria na validação.
}).refine((d) => timeToMinutes(d.openTime) < closingTimeToMinutes(d.closeTime), {
  message: 'Horário de abertura deve ser anterior ao fechamento',
  path: ['closeTime'],
})

export const updateScheduleSchema = z.object({
  schedules: z.array(scheduleItemSchema),
})

// Horário de funcionamento do estabelecimento (BusinessHours) — usado tanto
// pela plataforma (Configurações → Estabelecimento) quanto pelo briefing
// público (campo BUSINESS_HOURS). Diferente de scheduleItemSchema (Schedule,
// por quadra): aqui existe o intervalo entre reservas do dia.
export const dayHoursSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  openTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  closeTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  active: z.boolean().default(true),
  bufferMinutes: z.number().int().min(0).max(120).default(0),
}).refine((d) => timeToMinutes(d.openTime) < closingTimeToMinutes(d.closeTime), {
  message: 'Horário de abertura deve ser anterior ao fechamento',
  path: ['closeTime'],
})

export const availabilityQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD'),
})

// Upload de foto da quadra: o arquivo chega em base64 (sem o prefixo data:),
// já redimensionado pelo navegador. Tamanho/mime são validados no service.
export const createCourtPhotoSchema = z.object({
  data: z.string().min(1, 'Arquivo obrigatório'),
  mimeType: z.string().min(1, 'Tipo do arquivo obrigatório'),
})

export const courtFiltersSchema = z.object({
  active: z.enum(['true', 'false']).optional(),
  type: z.string().optional(),
}).merge(paginationParamsSchema)

export type CreateCourtInput = z.infer<typeof createCourtSchema>
export type UpdateCourtInput = z.infer<typeof updateCourtSchema>
export type UpdateScheduleInput = z.infer<typeof updateScheduleSchema>
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>
