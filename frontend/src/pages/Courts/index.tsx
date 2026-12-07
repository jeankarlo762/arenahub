import { useState, useEffect, useCallback } from 'react'
import { MapPin, Search, LayoutGrid } from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { Badge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { CourtSlotsPanel } from './CourtSlotsPanel'
import { CourtOccupancyBanner } from './CourtOccupancyBanner'
import { BookingForm } from '../Bookings/BookingForm'
import type { Court, AvailabilitySlot, CurrentBooking } from '../../types/court'
import * as courtsApi from '../../api/courts.api'
import { formatCurrency } from '../../utils/format'

// Layout dos cards de quadra — escolha do usuário, lembrada no navegador.
// Em telas pequenas continua sempre 1 por linha; a opção vale de `md` pra cima.
type CourtColumns = 1 | 2 | 3

const COLUMN_OPTIONS: { value: CourtColumns; label: string; title: string }[] = [
  { value: 1, label: '1', title: 'Uma quadra por linha' },
  { value: 2, label: '2', title: 'Duas quadras por linha' },
  { value: 3, label: '3', title: 'Três quadras por linha (padrão)' },
]

const COLUMN_CLASS: Record<CourtColumns, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 md:grid-cols-2',
  3: 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
}

const COLUMNS_STORAGE_KEY = 'courts:columns'

function readStoredColumns(): CourtColumns {
  const stored = Number(localStorage.getItem(COLUMNS_STORAGE_KEY))
  return stored === 1 || stored === 2 || stored === 3 ? stored : 3
}

export default function CourtsPage() {
  const [courts, setCourts] = useState<Court[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [bookingFormOpen, setBookingFormOpen] = useState(false)
  const [bookingPreSelect, setBookingPreSelect] = useState<{ courtId: string; date: string; startTimes: string[] } | undefined>()
  const [slotsRefreshKey, setSlotsRefreshKey] = useState(0)
  const [occupancyByCourtId, setOccupancyByCourtId] = useState<Record<string, CurrentBooking | null>>({})
  const [columns, setColumns] = useState<CourtColumns>(readStoredColumns)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await courtsApi.listCourts()
      setCourts(data)
    } finally {
      setLoading(false)
    }
  }, [])

  // Single batched poll for all court cards' occupancy banners, instead of
  // each card polling its own `/courts/:id/current-booking` endpoint.
  const loadOccupancy = useCallback(async () => {
    try {
      const data = await courtsApi.getCourtsOccupancy()
      const map: Record<string, CurrentBooking | null> = {}
      for (const item of data) map[item.courtId] = item.booking
      setOccupancyByCourtId(map)
    } catch {
      // silencioso — banner de ocupação simplesmente não atualiza neste ciclo
    }
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    loadOccupancy()
    const pollId = setInterval(loadOccupancy, 60_000)
    return () => clearInterval(pollId)
  }, [loadOccupancy])

  function changeColumns(value: CourtColumns) {
    setColumns(value)
    localStorage.setItem(COLUMNS_STORAGE_KEY, String(value))
  }

  function handleBookSlots(court: Court, date: string, slots: AvailabilitySlot[]) {
    setBookingPreSelect({ courtId: court.id, date, startTimes: slots.map((s) => s.startTime) })
    setBookingFormOpen(true)
  }

  const visibleCourts = courts.filter((c) => c.active && (!search || c.name.toLowerCase().includes(search.toLowerCase())))

  return (
    <Layout title="Quadras" subtitle="Modalidade, preço e ocupação de cada quadra">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          {/* Search bar */}
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar quadra..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-border focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 outline-none bg-surface"
            />
          </div>

          {/* Layout dos cards */}
          <div className="flex items-center gap-1 rounded-lg border border-border bg-surface p-1" title="Quadras por linha">
            <LayoutGrid size={14} className="ml-1.5 mr-0.5 text-fg-muted shrink-0" />
            {COLUMN_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => changeColumns(opt.value)}
                title={opt.title}
                aria-pressed={columns === opt.value}
                className={`w-7 h-7 rounded-md text-xs font-semibold transition-colors ${
                  columns === opt.value
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'text-fg-muted hover:bg-surface-hover'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {!loading && visibleCourts.length > 0 && (
          <p className="text-xs text-fg-muted">{visibleCourts.length} quadra{visibleCourts.length !== 1 ? 's' : ''}</p>
        )}

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" className="text-orange-500" />
          </div>
        ) : visibleCourts.length === 0 ? (
          <EmptyState
            icon={<MapPin size={48} />}
            title={search ? 'Nenhuma quadra encontrada' : 'Nenhuma quadra ativa'}
            description="Crie ou ative quadras em Configurações → Quadras"
          />
        ) : (
          <div className={`grid ${COLUMN_CLASS[columns]} gap-4`}>
            {visibleCourts.map((court) => (
              <div
                key={court.id}
                className="bg-surface rounded-2xl border border-border overflow-hidden flex flex-col"
              >
                <div className="relative h-36 bg-surface-hover shrink-0">
                  {court.photos && court.photos.length > 0 ? (
                    <img
                      src={courtsApi.courtPhotoUrl(court.photos[0].id)}
                      alt={court.name}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-fg-muted">
                      <MapPin size={36} className="opacity-50" />
                    </div>
                  )}
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <Badge label={court.type} variant="gray" />
                  </div>
                  <div className="absolute top-3 right-3">
                    {occupancyByCourtId[court.id] ? (
                      <Badge label="Em jogo" variant="red" />
                    ) : (
                      <Badge label="Livre" variant="green" />
                    )}
                  </div>
                </div>

                <div className="p-5 flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold text-fg text-lg leading-tight">{court.name}</h3>
                    <div className="text-right shrink-0">
                      <p className="text-lg font-semibold tracking-tight text-fg leading-none">
                        {formatCurrency(court.slotMinutes > 0 ? (court.pricePerSlot * 60) / court.slotMinutes : court.pricePerSlot)}
                      </p>
                      <p className="text-xs text-fg-muted mt-0.5">por hora</p>
                    </div>
                  </div>

                  <CourtOccupancyBanner
                    booking={occupancyByCourtId[court.id] ?? null}
                    onExpire={loadOccupancy}
                  />
                  <CourtSlotsPanel court={court} onBookSlots={handleBookSlots} refreshKey={slotsRefreshKey} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <BookingForm
        open={bookingFormOpen}
        onClose={() => { setBookingFormOpen(false); setSlotsRefreshKey((k) => k + 1) }}
        onSuccess={() => { setBookingFormOpen(false); setSlotsRefreshKey((k) => k + 1) }}
        courts={courts}
        preSelect={bookingPreSelect}
      />
    </Layout>
  )
}
