// Nomes de pessoa com a primeira letra de cada palavra maiúscula — "JOÃO DA SILVA" e "joão da silva"
// viram "João da Silva". Mesma regra do frontend (utils/format.ts → formatPersonName).

// Palavras que ficam minúsculas no meio do nome: "Maria da Silva", "João dos Santos e Souza".
const NAME_PARTICLES = new Set(['da', 'das', 'de', 'di', 'do', 'dos', 'du', 'e'])

/** `surname`: campo só de sobrenome ("de Oliveira"), em que a partícula do começo também fica minúscula. */
export function formatPersonName(value: string, opts: { surname?: boolean } = {}): string {
  const words = value.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean)
  return words
    .map((word, i) => {
      const lower = word.toLocaleLowerCase('pt-BR')
      if ((i > 0 || opts.surname) && NAME_PARTICLES.has(lower)) return lower
      // Primeira letra da palavra e depois de hífen/apóstrofo: "Ana-Maria D'Ávila".
      return lower.replace(/(^|[-'’])(\p{L})/gu, (_m, sep: string, letter: string) => sep + letter.toLocaleUpperCase('pt-BR'))
    })
    .join(' ')
}

/**
 * Campos de nome de pessoa, por model do Prisma. O middleware em shared/config/database.ts formata
 * esses campos em toda gravação (create, update, upsert, createMany, updateMany), venha de onde vier:
 * link público, painel, CRM ou script.
 */
export const PERSON_NAME_FIELDS: Readonly<Record<string, readonly string[]>> = {
  User: ['name'],
  Client: ['firstName', 'lastName'],
  Booking: ['customerName'],
  BookingParticipant: ['name', 'bookedByName'],
  BarOrder: ['customerName'],
  Rental: ['clientName'],
  Player: ['name'],
  TournamentTeam: ['contactName'],
  CouponRedemption: ['customerName'],
}

// Campos que guardam só o sobrenome (vêm depois do nome na tela).
const SURNAME_FIELDS = new Set(['Client.lastName'])

type WriteData = Record<string, unknown>

/** Formata, no próprio objeto, os campos de nome presentes em `data` (string ou { set: string }). */
export function formatPersonNameFields(model: string, data: WriteData | undefined | null): void {
  const fields = PERSON_NAME_FIELDS[model]
  if (!fields || !data || typeof data !== 'object') return
  // A sessão do rotativo usa o nome da faixa ("Rotativo · Noite"), não de uma pessoa.
  if (model === 'Booking' && data.rotating === true) return
  for (const field of fields) {
    const opts = { surname: SURNAME_FIELDS.has(`${model}.${field}`) }
    const value = data[field]
    if (typeof value === 'string') {
      data[field] = formatPersonName(value, opts)
    } else if (value && typeof value === 'object' && typeof (value as { set?: unknown }).set === 'string') {
      (value as { set: string }).set = formatPersonName((value as { set: string }).set, opts)
    }
  }
}
