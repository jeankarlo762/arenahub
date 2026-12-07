import { z } from 'zod'

// Mensagens padrão do Zod em português do Brasil. Valem só quando o schema não
// traz mensagem própria; o que não está aqui cai no locale `pt` do Zod.
const fallback = z.locales.pt().localeError

const TYPE_NAMES: Record<string, string> = {
  string: 'um texto',
  number: 'um número',
  int: 'um número inteiro',
  boolean: 'verdadeiro ou falso',
  array: 'uma lista',
  object: 'um objeto',
  date: 'uma data',
}

const FORMAT_NAMES: Record<string, string> = {
  email: 'E-mail inválido',
  url: 'Endereço (URL) inválido',
  uuid: 'Identificador inválido',
  datetime: 'Data e hora inválidas',
  date: 'Data inválida',
  time: 'Horário inválido',
  regex: 'Formato inválido',
}

function sizeUnit(origin: string | undefined): string {
  if (origin === 'string') return ' caracteres'
  if (origin === 'array' || origin === 'set') return ' itens'
  return ''
}

const localeError: z.core.$ZodErrorMap = (issue) => {
  switch (issue.code) {
    case 'invalid_type':
      if (issue.input === undefined) return 'Campo obrigatório'
      return `Valor inválido: esperado ${TYPE_NAMES[issue.expected] ?? issue.expected}`
    case 'too_small': {
      const unit = sizeUnit(issue.origin)
      if (issue.origin === 'string' && Number(issue.minimum) === 1) return 'Campo obrigatório'
      return `Mínimo de ${issue.minimum}${unit}`
    }
    case 'too_big':
      return `Máximo de ${issue.maximum}${sizeUnit(issue.origin)}`
    case 'invalid_format':
      return FORMAT_NAMES[issue.format] ?? 'Formato inválido'
    case 'invalid_value':
      return 'Opção inválida'
    case 'unrecognized_keys':
      return `Campo não permitido: ${issue.keys.join(', ')}`
    default:
      return fallback(issue)
  }
}

let configured = false

export function configureZodMessages(): void {
  if (configured) return
  z.config({ localeError })
  configured = true
}
