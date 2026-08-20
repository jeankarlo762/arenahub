const CSV_BOM = String.fromCharCode(0xfeff)

// Prefixa valores que comecam com =, +, -, @ ou tab com um apostrofo neutro
// pra evitar CSV/formula injection ao abrir o arquivo no Excel/Sheets.
export function csvCell(value: string | number): string {
  const str = String(value)
  const safe = /^[=+\-@\t]/.test(str) ? `'${str}` : str
  return `"${safe.replace(/"/g, '""')}"`
}

export function downloadCsv(rows: (string | number)[][], filename: string) {
  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n')
  const blob = new Blob([CSV_BOM + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
