import { isValidBrazilianPhone, isValidCNPJ, isValidCPF } from '../../shared/lib/br-document'

export const PIX_KEY_TYPES = ['CPF', 'CNPJ', 'EMAIL', 'PHONE', 'EVP'] as const
export type PixKeyType = (typeof PIX_KEY_TYPES)[number]

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EVP_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * Deixa a chave no formato que vai dentro do código Pix (o mesmo do DICT):
 * CPF/CNPJ só números, e-mail minúsculo, celular +55DDDNÚMERO, aleatória minúscula.
 * Devolve null se a chave não for válida para o tipo escolhido.
 */
export function normalizePixKey(type: PixKeyType, raw: string): string | null {
  const value = raw.trim()
  const digits = value.replace(/\D/g, '')
  switch (type) {
    case 'CPF':
      return isValidCPF(digits) ? digits : null
    case 'CNPJ':
      return isValidCNPJ(digits) ? digits : null
    case 'EMAIL': {
      const email = value.toLowerCase()
      return email.length <= 77 && EMAIL_REGEX.test(email) ? email : null
    }
    case 'PHONE': {
      // Aceita com ou sem o 55 na frente: (48) 99999-9999, 48999999999, +55 48 99999-9999.
      const national = digits.length >= 12 && digits.startsWith('55') ? digits.slice(2) : digits
      return isValidBrazilianPhone(national) ? `+55${national}` : null
    }
    case 'EVP': {
      const evp = value.toLowerCase()
      return EVP_REGEX.test(evp) ? evp : null
    }
  }
}
