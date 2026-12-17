import { useState, useEffect, useCallback } from 'react'
import { MapPin, Search, LayoutGrid } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Layout } from '../../components/layout/Layout'
import { PageHead } from '../../components/layout/PageHead'
import { Button } from '../../components/ui/Button'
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

  const navigate = useNavigate()
  const visibleCourts = courts.filter((c) => c.active && (!search || c.name.toLowerCase().includes(search.toLowerCase())))

  return (
    <Layout title="Quadras" hideTitle>
      <div className="flex flex-col gap-4">
        <PageHead
          title="Quadras"
          subtitle={loading ? 'Carregando…' : `${visibleCourts.length} ${visibleCourts.length === 1 ? 'quadra ativa' : 'quadras ativas'} · modalidade, preço e ocupação`}
        >
          <Button variant="secondary" onClick={() => navigate('/settings')}>Horários de funcionamento</Button>
          <Button onClick={() => navigate('/settings')}>Nova quadra</Button>
        </PageHead>

        <div className="flex items-center justify-between gap-4 flex-wrap">
          {/* Search bar */}
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar quadra..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 h-10 text-sm rounded-full border border-border focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 outline-none bg-surface text-fg placeholder:text-fg-muted"
            />
          </div>

          {/* Layout dos cards */}
          <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-1" title="Quadras por linha">
            <LayoutGrid size={14} className="ml-1.5 mr-0.5 text-fg-muted shrink-0" />
            {COLUMN_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => changeColumns(opt.value)}
                title={opt.title}
                aria-pressed={columns === opt.value}
                className={`w-7 h-7 rounded-full text-xs font-semibold transition-colors ${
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
                {/* Cabeçalho do cartão (visual Pulso): nome, modalidade e situação */}
                <div className="px-5 pt-5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold tracking-tight text-fg truncate">{court.name}</h3>
                    <p className="text-xs text-fg-muted truncate">{court.type}</p>
                  </div>
                  {occupancyByCourtId[court.id] ? <Badge label="Em jogo" variant="red" /> : <Badge label="Livre" variant="green" />}
                </div>
                <div className="mx-5 mt-3 h-28 rounded-[14px] overflow-hidden bg-surface-hover shrink-0">
                  {court.photos && court.photos.length > 0 ? (
                    <img
                      src={courtsApi.courtPhotoUrl(court.photos[0].id)}
                      alt={court.name}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-fg-muted">
                      <MapPin size={32} className="opacity-50" />
                    </div>
                  )}
                </div>

                <div className="p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                    <span className="text-sm font-medium text-fg">Preço</span>
                    <span className="text-sm text-fg tabular-nums">
                      {formatCurrency(court.slotMinutes > 0 ? (court.pricePerSlot * 60) / court.slotMinutes : court.pricePerSlot)} por hora
                    </span>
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
