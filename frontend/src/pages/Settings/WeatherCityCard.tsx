import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { CloudSun } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import * as weatherApi from '../../api/weather.api'
import { invalidateRainForecastCache } from '../../hooks/useRainForecast'
import { errMsg } from '../../utils/apiError'

// Cidade da arena: usada na previsão de chuva mostrada ao lado do horário dos agendamentos.
export function WeatherCityCard() {
  const [city, setCity] = useState('')
  const [savedCity, setSavedCity] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    weatherApi.getWeatherCity()
      .then((res) => { setSavedCity(res.configured ? res.city : null); setCity(res.configured ? res.city ?? '' : '') })
      .catch(() => { /* opcional: sem cidade, o indicador só não aparece */ })
  }, [])

  async function save() {
    if (!city.trim()) return
    setSaving(true)
    try {
      const res = await weatherApi.setWeatherCity(city.trim())
      setSavedCity(res.city)
      setCity(res.city ?? '')
      invalidateRainForecastCache()
      toast.success(`Previsão do tempo configurada para ${res.city}`)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar a cidade')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    setSaving(true)
    try {
      await weatherApi.clearWeatherCity()
      setSavedCity(null)
      setCity('')
      invalidateRainForecastCache()
      toast.success('Previsão do tempo desativada')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover a cidade')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2">
        <CloudSun size={15} className="text-sky-500" />
        <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">Previsão do tempo</p>
      </div>
      <div className="px-5 py-4 flex flex-col gap-3">
        <p className="text-xs text-gray-400 dark:text-gray-500">
          Informe a cidade da arena para mostrar a chance de chuva ao lado do horário dos agendamentos
          (próximos 7 dias): sol = baixa, nuvem = média, chuva = alta.
        </p>
        <div className="flex items-end gap-3 flex-wrap">
          <div className="flex-1 min-w-[220px]">
            <Input
              label="Cidade"
              value={city}
              placeholder="Ex.: Florianópolis"
              onChange={(e) => setCity(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') save() }}
            />
          </div>
          <Button onClick={save} loading={saving} disabled={!city.trim() || city.trim() === savedCity}>
            Salvar
          </Button>
          {savedCity && (
            <Button variant="ghost" onClick={remove} disabled={saving}>
              Desativar
            </Button>
          )}
        </div>
        {savedCity && <p className="text-xs text-gray-500 dark:text-gray-400">Configurado: {savedCity}</p>}
      </div>
    </div>
  )
}
