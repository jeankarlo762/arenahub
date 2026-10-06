import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { CloudSun, LocateFixed } from 'lucide-react'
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
  const [locating, setLocating] = useState(false)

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

  // Pede a localização ao navegador (o Chrome mostra o aviso de permissão) e tenta
  // descobrir o nome da cidade; se não conseguir, salva só as coordenadas.
  function handleUseMyLocation() {
    if (!('geolocation' in navigator)) {
      toast.error('Este navegador não permite obter a localização. Digite a cidade.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        let label: string | undefined
        try {
          const r = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=pt`,
          )
          if (r.ok) {
            const g = (await r.json()) as { city?: string; locality?: string; principalSubdivisionCode?: string }
            const name = g.city || g.locality
            const uf = g.principalSubdivisionCode?.split('-')[1]
            if (name) label = uf ? `${name} - ${uf}` : name
          }
        } catch { /* sem nome da cidade: segue só com as coordenadas */ }
        try {
          const res = await weatherApi.setWeatherLocation(latitude, longitude, label)
          setSavedCity(res.city)
          setCity(res.city ?? '')
          invalidateRainForecastCache()
          toast.success(`Previsão do tempo configurada para ${res.city}`)
        } catch (err) {
          toast.error(errMsg(err) ?? 'Erro ao salvar a localização')
        } finally {
          setLocating(false)
        }
      },
      (err) => {
        setLocating(false)
        toast.error(
          err.code === err.PERMISSION_DENIED
            ? 'Permissão de localização negada. Libere no cadeado da barra de endereço do navegador ou digite a cidade.'
            : 'Não foi possível obter a localização. Digite a cidade.',
        )
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 },
    )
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
          Use a localização do navegador (de preferência com o computador na arena) ou informe a cidade para mostrar a chance de chuva ao lado do horário dos agendamentos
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
          <Button variant="secondary" onClick={handleUseMyLocation} loading={locating} disabled={saving}>
            <LocateFixed size={15} /> Usar minha localização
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
