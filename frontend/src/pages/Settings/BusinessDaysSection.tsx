import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { CalendarDays } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import * as settingsApi from '../../api/settings.api'
import type { DayHours } from '../../api/settings.api'
import { WEEKDAY_LABELS } from '../../constants/shared'
import { errMsg } from '../../utils/apiError'

/**
 * Dias da semana em que o estabelecimento atende — vale pra todas as
 * quadras, além da restrição própria de cada uma (Configurações da quadra →
 * "Dias da semana"). Um dia fechado aqui fecha o estabelecimento inteiro
 * nesse dia, mesmo que a quadra não tenha nenhuma restrição própria.
 * Reaproveita o cadastro de BusinessHours — só o campo `active` de cada dia
 * é editado aqui; o horário em si continua vindo da união dos Turnos.
 */
export function BusinessDaysSection() {
  const [days, setDays] = useState<DayHours[]>([])
  const [saved, setSaved] = useState<DayHours[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await settingsApi.getBusinessHours()
      setDays(data)
      setSaved(data)
    } catch {
      toast.error('Erro ao carregar os dias de funcionamento')
    } finally {
      setLoading(false)
    }
  }, [])

  const isDirty = days.some((d) => d.active !== saved.find((s) => s.dayOfWeek === d.dayOfWeek)?.active)

  useEffect(() => { load() }, [load])

  function toggleDay(dayOfWeek: number) {
    setDays((prev) => prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, active: !d.active } : d)))
  }

  async function save() {
    if (!days.some((d) => d.active)) {
      toast.error('Selecione ao menos um dia da semana')
      return
    }
    setSaving(true)
    try {
      const result = await settingsApi.saveBusinessHours(days)
      setDays(result)
      setSaved(result)
      toast.success('Dias de funcionamento salvos')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar os dias de funcionamento')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-10"><Spinner size="lg" className="text-orange-500" /></div>
  }

  return (
    <div className="max-w-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 dark:border-gray-800">
        <div className="w-9 h-9 bg-orange-500 rounded-xl flex items-center justify-center">
          <CalendarDays size={18} className="text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Dias da semana</p>
          <p className="text-xs text-gray-400 dark:text-gray-500">
            Dias em que o estabelecimento atende. Nos dias desmarcados, nenhuma quadra aceita reservas.
          </p>
        </div>
      </div>

      <div className="px-6 py-5 flex flex-col gap-4">
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAY_LABELS.map((label, dayOfWeek) => {
            const active = days.find((d) => d.dayOfWeek === dayOfWeek)?.active ?? true
            return (
              <button
                key={dayOfWeek}
                type="button"
                onClick={() => toggleDay(dayOfWeek)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                  active
                    ? 'bg-orange-500 border-orange-500 text-white'
                    : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-orange-300'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>

        <div className="flex justify-end">
          <Button onClick={save} loading={saving} disabled={!isDirty || saving}>
            Salvar dias
          </Button>
        </div>
      </div>
    </div>
  )
}
