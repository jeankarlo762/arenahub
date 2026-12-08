// Validações de formato/dígito verificador para documentos e telefones
// brasileiros — usadas no briefing de Cadastro pra rejeitar CNPJ/telefone
// "com a cara certa" mas inválido (ex.: 11.111.111/1111-11).

function onlyDigits(value: string): string {
  return value.replace(/\D/g, '')
}

/** Valida CNPJ pelo algoritmo oficial dos dois dígitos verificadores. */
export function isValidCNPJ(value: string): boolean {
  const digits = onlyDigits(value)
  if (digits.length !== 14) return false
  if (/^(\d)\1{13}$/.test(digits)) return false // todos os dígitos iguais

  const calcCheckDigit = (base: string, weights: number[]): number => {
    const sum = base
      .split('')
      .reduce((acc, digit, i) => acc + Number(digit) * weights[i], 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }

  const base = digits.slice(0, 12)
  const d1 = calcCheckDigit(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const d2 = calcCheckDigit(base + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])

  return digits === base + String(d1) + String(d2)
}

/** Valida telefone BR (fixo/celular) com DDD: 10 ou 11 dígitos, DDD 11-99. */
export function isValidBrazilianPhone(value: string): boolean {
  const digits = onlyDigits(value)
  if (digits.length !== 10 && digits.length !== 11) return false
  const ddd = Number(digits.slice(0, 2))
  if (ddd < 11 || ddd > 99) return false
  if (/^(\d)\1+$/.test(digits)) return false // todos os dígitos iguais
  return true
}

/** Valida CPF pelo algoritmo oficial dos dois dígitos verificadores. */
export function isValidCPF(value: string): boolean {
  const digits = onlyDigits(value)
  if (digits.length !== 11) return false
  if (/^(\d)\1{10}$/.test(digits)) return false // todos os dígitos iguais

  const calcCheckDigit = (base: string): number => {
    const firstWeight = base.length + 1
    const sum = base.split('').reduce((acc, digit, i) => acc + Number(digit) * (firstWeight - i), 0)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }

  const base = digits.slice(0, 9)
  const d1 = calcCheckDigit(base)
  const d2 = calcCheckDigit(base + d1)
  return digits === base + String(d1) + String(d2)
}
