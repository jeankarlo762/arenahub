// Dinheiro em real para mensagens, e-mails e erros: sempre com centavos e separador de milhar.

/** "1.234,56" — sem o "R$", para modelos que já trazem o símbolo (ex.: "R$ {total}"). */
export function formatMoneyNumber(value: number | string | null | undefined): string {
  const n = Number(value ?? 0)
  return (Number.isFinite(n) ? n : 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** "R$ 1.234,56" */
export function formatBRL(value: number | string | null | undefined): string {
  return `R$ ${formatMoneyNumber(value)}`
}
