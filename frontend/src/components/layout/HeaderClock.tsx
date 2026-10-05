import { useEffect, useState } from 'react'

const TZ = 'America/Sao_Paulo'

const timeFmt = (seconds: boolean) =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds && { second: '2-digit' }),
    hour12: false,
  })

const dateFmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ,
  weekday: 'short',
  day: '2-digit',
  month: 'short',
})

// Relógio digital sempre no horário de Brasília, independente do fuso do aparelho.
export function HeaderClock({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  if (compact) {
    return (
      <span className="font-mono text-sm font-semibold tabular-nums text-gray-700 dark:text-gray-200" title="Horário de Brasília">
        {timeFmt(false).format(now)}
      </span>
    )
  }

  return (
    <div className="flex flex-col items-center leading-tight" title="Horário de Brasília">
      <span className="font-mono text-xl font-bold tabular-nums text-gray-900 dark:text-gray-100">
        {timeFmt(true).format(now)}
      </span>
      <span className="text-[11px] text-gray-500 dark:text-gray-400 capitalize">{dateFmt.format(now)} · Brasília</span>
    </div>
  )
}
