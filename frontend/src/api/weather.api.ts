import api from './axios'

export interface RainForecast {
  available: boolean
  city: string | null
  /** "YYYY-MM-DD" -> 24 posições (hora 0..23) com a probabilidade de chuva em % */
  days: Record<string, (number | null)[]>
  /** Resumo por dia para a previsão semanal (pode faltar em respostas antigas em cache). */
  daily?: DailyForecast[]
}

export interface DailyForecast {
  /** "YYYY-MM-DD" */
  date: string
  /** Código WMO do Open-Meteo (0 = céu limpo, 61 = chuva, 95 = trovoada...) */
  weatherCode: number | null
  tempMax: number | null
  tempMin: number | null
  /** Maior chance de chuva do dia, em % */
  rainChance: number | null
  /** Chuva acumulada no dia, em mm */
  rainMm: number | null
}

export interface WeatherCity {
  city: string | null
  configured: boolean
}

export async function getRainForecast(): Promise<RainForecast> {
  const res = await api.get<RainForecast>('/settings/weather')
  return res.data
}

export async function getWeatherCity(): Promise<WeatherCity> {
  const res = await api.get<WeatherCity>('/settings/weather-city')
  return res.data
}

export async function setWeatherCity(city: string): Promise<WeatherCity> {
  const res = await api.put<WeatherCity>('/settings/weather-city', { city })
  return res.data
}

export async function setWeatherLocation(latitude: number, longitude: number, label?: string): Promise<WeatherCity> {
  const res = await api.put<WeatherCity>('/settings/weather-location', { latitude, longitude, label })
  return res.data
}

export async function clearWeatherCity(): Promise<WeatherCity> {
  const res = await api.delete<WeatherCity>('/settings/weather-city')
  return res.data
}
