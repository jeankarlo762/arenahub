import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import { TimePeriodsSection } from './TimePeriodsSection'
import { ShiftsSection } from './ShiftsSection'
import * as courtsApi from '../../api/courts.api'
import type { Court } from '../../types/court'

export function SchedulesTab() {
  const [courts, setCourts] = useState<Court[]>([])
  const [selectedCourtId, setSelectedCourtId] = useState<string>('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const courtList = await courtsApi.listCourts({ active: true })
      setCourts(courtList)
      setSelectedCourtId((prev) => prev || courtList[0]?.id || '')
    } catch {
      toast.error('Erro ao carregar quadras')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) {
    return <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
  }

  if (courts.length === 0) {
    return <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-10">Nenhuma quadra ativa cadastrada ainda.</p>
  }

  return (
    <div className="flex flex-col gap-5">
      <ShiftsSection />

      {/* Seletor de quadra */}
      <div className="flex flex-wrap gap-2">
        {courts.map((court) => (
          <button
            key={court.id}
            type="button"
            onClick={() => setSelectedCourtId(court.id)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
              selectedCourtId === court.id
                ? 'bg-orange-500 border-orange-500 text-white'
                : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-orange-300'
            }`}
          >
            {court.name}
          </button>
        ))}
      </div>

      <TimePeriodsSection defaultCourtId={selectedCourtId} filterCourtId={selectedCourtId} />
    </div>
  )
}
