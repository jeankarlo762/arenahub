import { z } from 'zod'
import { timeToMinutes, closingTimeToMinutes } from '../shared/lib/date'

// Configurações → Estabelecimento. Campo null = "não definido" (cores padrão do ArenaHub, agenda sem limite
// além das faixas, duração por quadra).
const hex = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida (use #RRGGBB)')
  .transform((v) => v.toUpperCase())
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário inválido (HH:MM)')

// Atualização parcial: campo ausente = não mexe (a tela salva Aparência e Funcionamento separados, e uma
// não pode sobrescrever a outra). null = limpar.
export const establishmentSchema = z
  .object({
    brandPrimary: hex.nullable().optional(),
    brandSecondary: hex.nullable().optional(),
    brandTertiary: hex.nullable().optional(),
    openTime: time.nullable().optional(),
    closeTime: time.nullable().optional(),
    bookingDuration: z.number().int().min(15, 'Mínimo 15 minutos').max(600, 'Máximo 10 horas').nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.openTime === undefined && v.closeTime === undefined) return
    if (v.openTime === undefined || v.closeTime === undefined || (v.openTime === null) !== (v.closeTime === null)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['closeTime'], message: 'Informe o horário de abrir e o de fechar' })
      return
    }
    // "00:00" no fechamento é meia-noite (fim do dia).
    if (v.openTime && v.closeTime && timeToMinutes(v.openTime) >= closingTimeToMinutes(v.closeTime)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['closeTime'], message: 'O fechamento precisa ser depois da abertura' })
    }
  })

export type EstablishmentInput = z.infer<typeof establishmentSchema>
