import { forwardRef, type ChangeEvent, type FocusEvent, type InputHTMLAttributes } from 'react'
import { Input } from './Input'

// Campo de dinheiro em real: mostra "R$ 1.234,56" e a pessoa digita só números — os dois últimos
// viram centavos (digitar 8 0 0 0 dá R$ 80,00). Devolve sempre um número (ou null no campo opcional
// vazio), então o formulário não precisa lidar com vírgula ou ponto.

type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'inputMode'>

export interface MoneyInputProps extends NativeProps {
  value: number | string | null | undefined
  onValueChange: (value: number | null) => void
  /** Campo opcional: apagar tudo deixa vazio (null) em vez de R$ 0,00. */
  optional?: boolean
  label?: string
  error?: string
  /** Sem o visual do Input (label/erro): só o <input>, com a className recebida. */
  bare?: boolean
}

const MAX_DIGITS = 11 // até R$ 999.999.999,99

function toNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') return isFinite(value) ? value : null
  // String vinda de estado antigo do formulário: "80.5", "80,50" ou "1.234,56".
  const normalized = value.includes(',') ? value.replace(/\./g, '').replace(',', '.') : value
  const n = Number(normalized)
  return isFinite(n) ? n : null
}

export function formatMoneyField(value: number | string | null | undefined, optional = false): string {
  const n = toNumber(value)
  if (n === null) return optional ? '' : 'R$ 0,00'
  return `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(
  ({ value, onValueChange, optional = false, bare = false, placeholder, ...props }, ref) => {
    const display = formatMoneyField(value, optional)

    function handleChange(raw: string) {
      const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, MAX_DIGITS)
      if (!digits) {
        onValueChange(optional ? null : 0)
        return
      }
      onValueChange(Number(digits) / 100)
    }

    const shared = {
      ref,
      type: 'text' as const,
      inputMode: 'numeric' as const,
      autoComplete: 'off',
      value: display,
      placeholder: placeholder ?? 'R$ 0,00',
      onChange: (e: ChangeEvent<HTMLInputElement>) => handleChange(e.target.value),
      // Os números entram pela direita: o cursor fica sempre no fim do campo.
      onFocus: (e: FocusEvent<HTMLInputElement>) => {
        const el = e.currentTarget
        requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length))
        props.onFocus?.(e)
      },
    }

    if (bare) {
      const { label: _label, error: _error, ...rest } = props
      return <input {...rest} {...shared} />
    }
    return <Input {...props} {...shared} />
  },
)

MoneyInput.displayName = 'MoneyInput'
