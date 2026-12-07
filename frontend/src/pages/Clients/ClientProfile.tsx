import { useState, useEffect, useMemo } from 'react'
import { MessageCircle, CalendarPlus, Pencil, Trash2, Phone } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Spinner } from '../../components/ui/Spinner'
import type { Client } from '../../types/client'
import * as clientsApi from '../../api/clients.api'
import { formatCurrency, displayPhone } from '../../utils/format'
import { formatDate } from '../../utils/date'

interface ClientHistory {
  bookings: Array<{ id: string; date: string; startTime: string; endTime: string; courtName: string; totalPrice: number; status: string }>
  orders: Array<{ id: string; number: number; total: number; paymentMethod: string | null; createdAt: string; status: string }>
  totalSpent: number
  totalBookings: number
  totalOrders: number
}

const BOOKING_STATUS: Record<string, { label: string; variant: 'green' | 'red' | 'sky' | 'gray' }> = {
  CONFIRMED: { label: 'Confirmado', variant: 'green' },
  CANCELLED: { label: 'Cancelado', variant: 'red' },
  COMPLETED: { label: 'Concluído', variant: 'sky' },
  NO_SHOW: { label: 'Faltou', variant: 'gray' },
}

interface Props {
  client: Client
  onEdit: () => void
  onDelete: () => void
}

export function ClientProfile({ client, onEdit, onDelete }: Props) {
  const navigate = useNavigate()
  const [history, setHistory] = useState<ClientHistory | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    clientsApi.getClientHistory(client.id)
      .then((h) => { if (!cancelled) setHistory(h) })
      .catch(() => { if (!cancelled) { setHistory(null); toast.error('Erro ao carregar histórico do cliente') } })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [client.id])

  const stats = useMemo(() => {
    if (!history) return null
    const visits = history.bookings.filter((b) => b.status === 'COMPLETED' || b.status === 'CONFIRMED').length
    const noShows = history.bookings.filter((b) => b.status === 'NO_SHOW').length
    const events = history.totalBookings + history.totalOrders
    const avg = events > 0 ? history.totalSpent / events : 0
    const counts = new Map<string, number>()
    for (const b of history.bookings) counts.set(b.courtName, (counts.get(b.courtName) ?? 0) + 1)
    const fav = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—'
    return { visits, noShows, avg, fav }
  }, [history])

  const digits = (client.phone ?? '').replace(/\D/g, '')
  const wa = digits.length >= 10 ? `https://wa.me/${digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`}` : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-full bg-primary-soft flex items-center justify-center shrink-0">
          <span className="text-base font-extrabold italic text-primary-soft-fg">{client.firstName[0]}{client.lastName[0]}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-base font-extrabold italic text-fg truncate">{client.firstName} {client.lastName}</p>
          {client.phone && (
            <p className="flex items-center gap-1 text-sm text-fg-muted"><Phone size={12} />{displayPhone(client.phone)}</p>
          )}
          <p className="text-xs text-fg-muted">Cliente desde {formatDate(client.createdAt)}</p>
        </div>
        <div className="flex gap-1 shrink-0">
          <button onClick={onEdit} title="Editar" className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-surface-hover transition-colors"><Pencil size={15} /></button>
          <button onClick={onDelete} title="Remover" className="p-1.5 rounded-lg text-fg-muted hover:text-tone-red-fg hover:bg-tone-red-bg transition-colors"><Trash2 size={15} /></button>
        </div>
      </div>

      {loading || !history || !stats ? (
        <div className="flex justify-center py-10"><Spinner size="md" className="text-primary-500" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {[
              { l: 'Visitas', v: String(stats.visits) },
              { l: 'Ticket médio', v: formatCurrency(stats.avg) },
              { l: 'Faltas', v: String(stats.noShows) },
              { l: 'Quadra favorita', v: stats.fav },
            ].map((k) => (
              <div key={k.l} className="bg-surface-hover rounded-[10px] px-3 py-2.5 min-w-0">
                <p className="text-[11px] text-fg-muted">{k.l}</p>
                <p className="text-sm font-extrabold italic text-fg truncate">{k.v}</p>
              </div>
            ))}
          </div>

          <div className="flex items-end justify-between border-y border-border py-3">
            <span className="text-sm text-fg-muted">Total gasto</span>
            <span className="text-[24px] leading-none font-extrabold italic tracking-[-.02em] text-fg">{formatCurrency(history.totalSpent)}</span>
          </div>

          <div>
            <h3 className="text-sm font-bold italic text-fg mb-2">Últimas reservas</h3>
            {history.bookings.length === 0 ? (
              <p className="text-sm text-fg-muted">Nenhuma reserva registrada</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {history.bookings.slice(0, 4).map((b) => {
                  const st = BOOKING_STATUS[b.status]
                  return (
                    <li key={b.id} className="flex items-center gap-2 bg-surface-hover rounded-[10px] px-3 py-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-fg truncate">{b.courtName}</p>
                        <p className="text-xs text-fg-muted">{formatDate(b.date)} · {b.startTime}–{b.endTime}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold italic text-fg">{formatCurrency(b.totalPrice)}</p>
                        {st && <Badge label={st.label} variant={st.variant} />}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </>
      )}

      <div className="flex gap-2">
        {wa ? (
          <a href={wa} target="_blank" rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-2 h-[38px] rounded-lg text-sm font-semibold italic bg-surface border border-border text-fg hover:bg-surface-hover transition-colors">
            <MessageCircle size={15} /> WhatsApp
          </a>
        ) : null}
        <Button className="flex-1" onClick={() => navigate('/bookings')}>
          <CalendarPlus size={15} /> Reservar
        </Button>
      </div>
    </div>
  )
}
