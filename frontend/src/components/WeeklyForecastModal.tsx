import { createPortal } from 'react-dom'
import {
  Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudLightning, Droplets, MapPin,
  type LucideIcon,
} from 'lucide-react'
import { Modal } from './ui/Modal'
import { RAIN_LOW_MAX, RAIN_MEDIUM_MAX } from './RainIndicator'
import type { DailyForecast, RainForecast } from '../api/weather.api'

const TZ = 'America/Sao_Paulo'
// Faixa de horas mostrada na barrinha de chuva de cada dia (horário de funcionamento típico).
const FIRST_HOUR = 6
const LAST_HOUR = 23

const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const weekdayFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long' })
const dayMonthFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' })

// Códigos WMO usados pelo Open-Meteo → ícone e descrição.
function describeWeather(code: number | null): { Icon: LucideIcon; label: string; color: string } {
  if (code == null) return { Icon: Cloud, label: '—', color: 'text-slate-400' }
  if (code === 0) return { Icon: Sun, label: 'Céu limpo', color: 'text-amber-500 dark:text-amber-400' }
  if (code <= 2) return { Icon: CloudSun, label: 'Poucas nuvens', color: 'text-amber-500 dark:text-amber-400' }
  if (code === 3) return { Icon: Cloud, label: 'Nublado', color: 'text-slate-500 dark:text-slate-400' }
  if (code === 45 || code === 48) return { Icon: CloudFog, label: 'Neblina', color: 'text-slate-500 dark:text-slate-400' }
  if (code >= 51 && code <= 57) return { Icon: CloudDrizzle, label: 'Garoa', color: 'text-sky-500 dark:text-sky-400' }
  if (code === 65 || code === 82) return { Icon: CloudRain, label: 'Chuva forte', color: 'text-blue-600 dark:text-blue-400' }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 81)) return { Icon: CloudRain, label: 'Chuva', color: 'text-blue-600 dark:text-blue-400' }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { Icon: CloudSnow, label: 'Neve', color: 'text-sky-400' }
  if (code >= 95) return { Icon: CloudLightning, label: 'Trovoadas', color: 'text-violet-600 dark:text-violet-400' }
  return { Icon: Cloud, label: 'Nublado', color: 'text-slate-500 dark:text-slate-400' }
}

function rainColor(chance: number | null): string {
  if (chance == null) return 'bg-gray-200 dark:bg-gray-700'
  if (chance > RAIN_MEDIUM_MAX) return 'bg-blue-500'
  if (chance > RAIN_LOW_MAX) return 'bg-slate-400'
  return 'bg-amber-400'
}

function rainText(chance: number | null): string {
  if (chance == null) return 'text-gray-400'
  if (chance > RAIN_MEDIUM_MAX) return 'text-blue-600 dark:text-blue-400'
  if (chance > RAIN_LOW_MAX) return 'text-slate-500 dark:text-slate-400'
  return 'text-amber-600 dark:text-amber-400'
}

function dayLabel(date: string, today: string, tomorrow: string): { title: string; sub: string } {
  const d = new Date(`${date}T12:00:00Z`)
  const weekday = weekdayFmt.format(d)
  const dm = dayMonthFmt.format(d)
  if (date === today) return { title: 'Hoje', sub: `${weekday}, ${dm}` }
  if (date === tomorrow) return { title: 'Amanhã', sub: `${weekday}, ${dm}` }
  return { title: weekday.replace('-feira', ''), sub: dm }
}

const round = (n: number | null) => (n == null ? '—' : `${Math.round(n)}°`)

// Quando o backend ainda não manda o resumo diário, monta só a chance de chuva a partir das horas.
function fallbackDaily(forecast: RainForecast): DailyForecast[] {
  return Object.keys(forecast.days).sort().map((date) => {
    const vals = forecast.days[date].filter((v): v is number => v != null)
    return {
      date,
      weatherCode: null,
      tempMax: null,
      tempMin: null,
      rainChance: vals.length ? Math.max(...vals) : null,
      rainMm: null,
    }
  })
}

function DayRow({ day, hours, today, tomorrow }: {
  day: DailyForecast
  hours: (number | null)[] | undefined
  today: string
  tomorrow: string
}) {
  const { Icon, label, color } = describeWeather(day.weatherCode)
  const { title, sub } = dayLabel(day.date, today, tomorrow)
  const nowHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(new Date()))

  return (
    <li className={`py-3 ${day.date === today ? 'bg-sky-50/60 dark:bg-sky-900/10 -mx-4 px-4 sm:-mx-6 sm:px-6' : ''}`}>
      <div className="flex items-center gap-3">
        <div className="w-24 shrink-0">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 capitalize">{title}</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 capitalize">{sub}</p>
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Icon size={26} className={`${color} shrink-0`} aria-hidden />
          <span className="text-xs text-gray-600 dark:text-gray-300 truncate hidden sm:inline">{label}</span>
        </div>

        <div className="flex flex-col items-end shrink-0 w-[4.5rem]">
          <span className={`inline-flex items-center gap-1 text-sm font-semibold ${rainText(day.rainChance)}`} title="Maior chance de chuva no dia">
            <Droplets size={13} aria-hidden />
            {day.rainChance == null ? '—' : `${day.rainChance}%`}
          </span>
          {day.rainMm != null && day.rainMm > 0 && (
            <span className="text-[11px] text-gray-500 dark:text-gray-400">{day.rainMm.toFixed(1).replace('.', ',')} mm</span>
          )}
        </div>

        {(day.tempMax != null || day.tempMin != null) && (
          <div className="text-right shrink-0 w-14 tabular-nums">
            <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{round(day.tempMax)}</span>
            <span className="text-sm text-gray-400 dark:text-gray-500"> / {round(day.tempMin)}</span>
          </div>
        )}
      </div>

      {hours && (
        <div className="mt-2 pl-0 sm:pl-[6.75rem]">
          <div className="flex items-end gap-[2px] h-6" aria-label="Chance de chuva por hora">
            {Array.from({ length: LAST_HOUR - FIRST_HOUR + 1 }, (_, i) => {
              const h = FIRST_HOUR + i
              const v = hours[h]
              const past = day.date === today && h < nowHour
              return (
                <div
                  key={h}
                  className={`flex-1 rounded-sm ${rainColor(v)} ${past ? 'opacity-30' : ''}`}
                  style={{ height: `${Math.max(12, v ?? 0)}%` }}
                  title={`${String(h).padStart(2, '0')}h: ${v == null ? 'sem previsão' : `${v}% de chuva`}`}
                />
              )
            })}
          </div>
          <div className="flex justify-between text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 tabular-nums">
            <span>{FIRST_HOUR}h</span><span>12h</span><span>18h</span><span>{LAST_HOUR}h</span>
          </div>
        </div>
      )}
    </li>
  )
}

// Legenda das cores das barrinhas por hora (mesmas faixas de rainColor/RainIndicator).
const LEGEND_ITEMS: { swatch: string; label: string }[] = [
  { swatch: 'bg-amber-400', label: `Baixa (0–${RAIN_LOW_MAX}%)` },
  { swatch: 'bg-slate-400', label: `Média (${RAIN_LOW_MAX + 1}–${RAIN_MEDIUM_MAX}%)` },
  { swatch: 'bg-blue-500', label: `Alta (${RAIN_MEDIUM_MAX + 1}% ou mais)` },
  { swatch: 'bg-gray-200 dark:bg-gray-700', label: 'Sem previsão' },
]

function RainLegend() {
  return (
    <div className="mb-2 rounded-lg border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/40 px-3 py-2">
      <p className="text-[11px] font-medium text-gray-600 dark:text-gray-300 mb-1.5">
        Barras: chance de chuva por hora
      </p>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {LEGEND_ITEMS.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400">
            <span className={`inline-block h-3 w-3 rounded-sm ${item.swatch}`} aria-hidden />
            {item.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400">
          <span className="inline-block h-3 w-3 rounded-sm bg-slate-400 opacity-30" aria-hidden />
          Horas que já passaram
        </li>
      </ul>
    </div>
  )
}

export function WeeklyForecastModal({ open, onClose, forecast }: {
  open: boolean
  onClose: () => void
  forecast: RainForecast | null
}) {
  if (!open) return null

  const now = new Date()
  const today = ymdFmt.format(now)
  const tomorrow = ymdFmt.format(new Date(now.getTime() + 24 * 60 * 60 * 1000))

  const daily = forecast?.available
    ? (forecast.daily?.length ? forecast.daily : fallbackDaily(forecast)).filter((d) => d.date >= today)
    : []

  // Portal no body: o relógio do cabeçalho fica dentro de um elemento com transform,
  // o que quebraria o posicionamento "fixed" do modal.
  return createPortal(
    <Modal open={open} onClose={onClose} title="Previsão da semana" size="lg">
      {forecast?.city && (
        <p className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 mb-1">
          <MapPin size={12} aria-hidden /> {forecast.city}
        </p>
      )}
      {daily.length > 0 && <RainLegend />}
      {daily.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center">
          Previsão indisponível no momento. Confira a cidade em Configurações &gt; Geral.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {daily.map((d) => (
              <DayRow key={d.date} day={d} hours={forecast?.days[d.date]} today={today} tomorrow={tomorrow} />
            ))}
          </ul>
          <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-3">
            Dados: Open-Meteo.
          </p>
        </>
      )}
    </Modal>,
    document.body,
  )
}
