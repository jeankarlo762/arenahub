import { Sun, Cloud, CloudRain } from 'lucide-react'
import type { RainForecast } from '../api/weather.api'

// Faixas da chance de chuva: baixa = sol, média = nuvem, alta = chuva.
export const RAIN_LOW_MAX = 29 // 0–29%
export const RAIN_MEDIUM_MAX = 59 // 30–59%; 60% ou mais = alta

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** Maior probabilidade de chuva entre as horas ocupadas pelo agendamento. null = sem previsão. */
export function rainChanceFor(
  forecast: RainForecast | null,
  date: string,
  startTime: string,
  endTime: string,
): number | null {
  if (!forecast?.available) return null
  const hours = forecast.days[date.slice(0, 10)]
  if (!hours) return null

  const start = toMinutes(startTime)
  let end = toMinutes(endTime)
  if (end <= start) end = 24 * 60 // "00:00" no término = meia-noite
  const firstHour = Math.floor(start / 60)
  const lastHour = Math.min(23, Math.ceil(end / 60) - 1)

  let max: number | null = null
  for (let h = firstHour; h <= lastHour; h++) {
    const v = hours[h]
    if (v != null && (max == null || v > max)) max = v
  }
  return max
}

interface RainIndicatorProps {
  forecast: RainForecast | null
  /** "YYYY-MM-DD" (ou ISO completo) */
  date: string
  startTime: string
  endTime: string
  size?: number
  className?: string
}

export function RainIndicator({ forecast, date, startTime, endTime, size = 14, className = '' }: RainIndicatorProps) {
  const chance = rainChanceFor(forecast, date, startTime, endTime)
  if (chance == null) return null

  let Icon = Sun
  let color = 'text-amber-500 dark:text-amber-400'
  let label = 'poucas chances de chuva'
  if (chance > RAIN_MEDIUM_MAX) {
    Icon = CloudRain
    color = 'text-blue-600 dark:text-blue-400'
    label = 'alta chance de chuva'
  } else if (chance > RAIN_LOW_MAX) {
    Icon = Cloud
    color = 'text-slate-500 dark:text-slate-400'
    label = 'chance média de chuva'
  }

  return (
    <span
      className={`inline-flex items-center gap-0.5 whitespace-nowrap font-medium ${color} ${className}`}
      title={`Previsão: ${chance}% de chuva — ${label}`}
    >
      <Icon size={size} aria-hidden />
      <span style={{ fontSize: Math.max(10, size - 2) }}>{chance}%</span>
    </span>
  )
}
