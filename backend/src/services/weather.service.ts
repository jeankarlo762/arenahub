import { prisma } from '../config/database'
import { getTenantId } from '../config/tenant-context'

// Previsão de chuva por hora via Open-Meteo (gratuita, sem chave). Usada só como
// informação para o administrador: probabilidade de chuva ao lado do horário dos
// agendamentos. A localização vem da cidade informada em Configurações > Geral.

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const FORECAST_DAYS = 7 // além disso a previsão deixa de ser confiável
const CACHE_TTL_MS = 30 * 60 * 1000
const REQUEST_TIMEOUT_MS = 6000

export interface RainForecast {
  available: boolean
  city: string | null
  // "YYYY-MM-DD" -> 24 posições (hora 0..23) com a probabilidade de chuva em %
  days: Record<string, (number | null)[]>
}

interface ForecastCacheEntry { at: number; days: RainForecast['days'] }
const forecastCache = new Map<string, ForecastCacheEntry>()

function requireTenantId(): string {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })
  return tenantId
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`Open-Meteo respondeu ${res.status}`)
  return (await res.json()) as T
}

export async function getWeatherCity() {
  const tenantId = requireTenantId()
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { weatherCity: true, weatherLat: true, weatherLon: true },
  })
  return { city: tenant?.weatherCity ?? null, configured: tenant?.weatherLat != null && tenant?.weatherLon != null }
}

export async function setWeatherCity(city: string) {
  const tenantId = requireTenantId()
  const name = city.trim()

  let found: { name: string; admin1?: string; latitude: number; longitude: number } | undefined
  try {
    const url = `${GEOCODING_URL}?name=${encodeURIComponent(name)}&count=1&language=pt&format=json&country_code=BR`
    const data = await fetchJson<{ results?: { name: string; admin1?: string; latitude: number; longitude: number }[] }>(url)
    found = data.results?.[0]
  } catch {
    throw Object.assign(new Error('Não foi possível consultar a localização agora. Tente novamente em instantes.'), { statusCode: 502 })
  }
  if (!found) {
    throw Object.assign(new Error('Cidade não encontrada. Confira o nome (ex.: Florianópolis).'), { statusCode: 404 })
  }

  const label = found.admin1 ? `${found.name} - ${found.admin1}` : found.name
  await prisma.tenant.update({
    where: { id: tenantId },
    data: { weatherCity: label, weatherLat: found.latitude, weatherLon: found.longitude },
  })
  return { city: label, configured: true }
}

// Localização obtida pelo navegador (permissão do Chrome): grava as coordenadas direto,
// sem geocodificar. `label` é só o nome exibido (cidade, quando o navegador conseguiu descobrir).
export async function setWeatherLocation(latitude: number, longitude: number, label?: string) {
  const tenantId = requireTenantId()
  const city = label?.trim() || 'Localização atual'
  await prisma.tenant.update({
    where: { id: tenantId },
    data: { weatherCity: city, weatherLat: latitude, weatherLon: longitude },
  })
  return { city, configured: true }
}

export async function clearWeatherCity() {
  const tenantId = requireTenantId()
  await prisma.tenant.update({
    where: { id: tenantId },
    data: { weatherCity: null, weatherLat: null, weatherLon: null },
  })
  return { city: null, configured: false }
}

export async function getRainForecast(): Promise<RainForecast> {
  const tenantId = requireTenantId()
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { weatherCity: true, weatherLat: true, weatherLon: true },
  })
  if (!tenant || tenant.weatherLat == null || tenant.weatherLon == null) {
    return { available: false, city: null, days: {} }
  }

  const key = `${tenant.weatherLat.toFixed(2)},${tenant.weatherLon.toFixed(2)}`
  const cached = forecastCache.get(key)
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return { available: true, city: tenant.weatherCity, days: cached.days }
  }

  try {
    const url =
      `${FORECAST_URL}?latitude=${tenant.weatherLat}&longitude=${tenant.weatherLon}` +
      `&hourly=precipitation_probability&timezone=America%2FSao_Paulo&forecast_days=${FORECAST_DAYS}`
    const data = await fetchJson<{ hourly?: { time: string[]; precipitation_probability: (number | null)[] } }>(url)
    const times = data.hourly?.time ?? []
    const probs = data.hourly?.precipitation_probability ?? []

    const days: RainForecast['days'] = {}
    times.forEach((t, i) => {
      // t = "2026-10-06T14:00" (já no fuso de Brasília por causa do parâmetro timezone)
      const [date, hhmm] = t.split('T')
      const hour = Number(hhmm?.slice(0, 2))
      if (!date || Number.isNaN(hour)) return
      if (!days[date]) days[date] = Array<number | null>(24).fill(null)
      days[date][hour] = probs[i] ?? null
    })

    forecastCache.set(key, { at: Date.now(), days })
    return { available: true, city: tenant.weatherCity, days }
  } catch {
    // Previsão é só informativa: se o serviço estiver fora, devolve o último cache
    // (mesmo vencido) ou nada, sem derrubar a tela.
    if (cached) return { available: true, city: tenant.weatherCity, days: cached.days }
    return { available: false, city: tenant.weatherCity, days: {} }
  }
}
