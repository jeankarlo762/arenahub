import api from './axios'

export interface RainForecast {
  available: boolean
  city: string | null
  /** "YYYY-MM-DD" -> 24 posições (hora 0..23) com a probabilidade de chuva em % */
  days: Record<string, (number | null)[]>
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
