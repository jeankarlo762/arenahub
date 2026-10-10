import { useEffect, useState } from 'react'
import { RainIndicator, rainChanceFor } from '../RainIndicator'
import { WeeklyForecastModal } from '../WeeklyForecastModal'
import { useRainForecast } from '../../hooks/useRainForecast'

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

// Data (YYYY-MM-DD) e hora cheia atuais em Brasília, para buscar a chance de chuva agora.
const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false })

// Relógio digital sempre no horário de Brasília, independente do fuso do aparelho.
export function HeaderClock({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState(() => new Date())
  const rainForecast = useRainForecast()
  const [weekOpen, setWeekOpen] = useState(false)

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const hh = hourFmt.format(now).slice(0, 2)
  const today = ymdFmt.format(now)
  const hasRain = rainChanceFor(rainForecast, today, `${hh}:00`, `${hh}:59`) != null
  // Clicar na previsão abre a previsão da semana.
  const rain = hasRain ? (
    <>
      <button
        type="button"
        onClick={() => setWeekOpen(true)}
        className="pointer-events-auto inline-flex items-center rounded-md px-1 -mx-1 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
        title="Ver previsão da semana"
        aria-label="Ver previsão da semana"
      >
        <RainIndicator
          forecast={rainForecast}
          date={today}
          startTime={`${hh}:00`}
          endTime={`${hh}:59`}
          size={compact ? 14 : 18}
        />
      </button>
      <WeeklyForecastModal open={weekOpen} onClose={() => setWeekOpen(false)} forecast={rainForecast} />
    </>
  ) : null

  if (compact) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="font-mono text-sm font-semibold tabular-nums text-gray-700 dark:text-gray-200" title="Horário de Brasília">
          {timeFmt(false).format(now)}
        </span>
        {rain}
      </span>
    )
  }

  return (
    <div className="flex flex-col items-center leading-tight" title="Horário de Brasília">
      <span className="inline-flex items-center gap-2">
        <span className="font-mono text-xl font-bold tabular-nums text-gray-900 dark:text-gray-100">
          {timeFmt(true).format(now)}
        </span>
        {rain}
      </span>
      <span className="text-[11px] text-gray-500 dark:text-gray-400 capitalize">{dateFmt.format(now)} · Brasília</span>
    </div>
  )
}
