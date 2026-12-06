import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Users, X, Plus, Receipt } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import type { Booking } from '../../types/booking'
import * as bookingsApi from '../../api/bookings.api'
import { formatCurrency, formatPhone, displayPhone, formatPersonName } from '../../utils/format'
import { errMsg } from '../../utils/apiError'

// Sessão rotativa na agenda: lista de inscritos, vagas, adicionar e remover.
// Cada participante tem a própria comanda com a vaga lançada (abre sozinha no dia,
// ou na hora pelo botão). Quem já tem comanda aberta no bar recebe a vaga nela.

const inputClass =
  'w-full h-9 rounded-lg border border-border px-2.5 text-sm bg-surface text-fg outline-none focus:border-primary-500'

interface Props {
  booking: Booking
  onChange: () => void
  /** Mostra a comanda de um participante. */
  onOpenOrder: (orderId: string) => void
  /** Muda quando as comandas foram abertas por fora (botão do cabeçalho): recarrega a lista. */
  refreshKey?: number
}

export function RotatingParticipants({ booking, onChange, onOpenOrder, refreshKey = 0 }: Props) {
  const [session, setSession] = useState<Booking | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      setSession(await bookingsApi.getBooking(booking.id))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao carregar participantes')
    } finally {
      setLoading(false)
    }
  }, [booking.id])

  useEffect(() => { load() }, [load, refreshKey])

  const participants = session?.participants ?? []
  const capacity = session?.capacity ?? null
  const full = capacity !== null && participants.length >= capacity
  const open = booking.status === 'CONFIRMED'

  async function add() {
    if (!name.trim()) { toast.error('Informe o nome'); return }
    setSaving(true)
    try {
      const updated = await bookingsApi.joinRotating({
        courtId: booking.courtId,
        date: booking.date.slice(0, 10),
        startTime: booking.startTime,
        customerName: name.trim(),
        customerPhone: phone || null,
        friends: [],
      })
      setSession(updated)
      setName('')
      setPhone('')
      setAdding(false)
      onChange()
      toast.success('Participante adicionado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao adicionar participante')
    } finally {
      setSaving(false)
    }
  }

  async function remove(participantId: string) {
    setBusyId(participantId)
    try {
      setSession(await bookingsApi.removeParticipant(booking.id, participantId))
      onChange()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover participante')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <div className="flex justify-center py-6"><Spinner className="text-link" /></div>

  return (
    <div className="border-t border-border pt-3 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-fg flex items-center gap-1.5">
          <Users size={15} /> Participantes
        </p>
        <span className={`text-xs font-semibold ${full ? 'text-tone-red-fg' : 'text-fg-muted'}`}>
          {capacity === null ? `${participants.length} inscritos` : full ? `Esgotado · ${capacity} vagas` : `${participants.length} de ${capacity} vagas`}
        </span>
      </div>

      {participants.length === 0 ? (
        <p className="text-xs text-fg-muted">Ninguém inscrito ainda.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {participants.map((p, i) => (
            <li key={p.id} className="flex items-center gap-2 px-3 py-2">
              <span className="w-6 text-xs text-fg-muted shrink-0">{i + 1}.</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-fg truncate">{p.name}</p>
                <p className="text-[11px] text-fg-muted truncate">
                  {[displayPhone(p.phone), p.bookedByName ? `amigo de ${p.bookedByName}` : null].filter(Boolean).join(' · ') || '—'}
                </p>
              </div>
              {p.orderId && (
                <button onClick={() => onOpenOrder(p.orderId as string)} title="Abrir comanda" className="text-link shrink-0">
                  <Receipt size={14} />
                </button>
              )}
              <span className="text-xs text-fg shrink-0">{formatCurrency(Number(p.price))}</span>
              {open && (
                <button
                  onClick={() => remove(p.id)}
                  disabled={busyId === p.id}
                  title="Remover participante"
                  className="text-fg-muted hover:text-tone-red-fg disabled:opacity-50 shrink-0"
                >
                  <X size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {open && !full && (
        adding ? (
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} onBlur={(e) => setName(formatPersonName(e.target.value))} placeholder="Nome" className={inputClass} />
            <input
              value={phone} inputMode="tel" placeholder="WhatsApp (opcional)"
              onChange={(e) => setPhone(formatPhone(e.target.value))} className={inputClass}
            />
            <div className="flex gap-2 shrink-0">
              <Button size="sm" onClick={add} loading={saving}>Adicionar</Button>
              <Button size="sm" variant="secondary" onClick={() => setAdding(false)} disabled={saving}>Cancelar</Button>
            </div>
          </div>
        ) : (
          <button onClick={() => setAdding(true)} className="self-start inline-flex items-center gap-1 text-xs font-semibold italic text-link hover:underline">
            <Plus size={13} /> Adicionar participante
          </button>
        )
      )}
      <p className="text-[11px] text-fg-muted">A comanda de cada participante abre sozinha no dia do horário, com a vaga já lançada. Quem já tem comanda aberta no bar recebe a vaga nela.</p>
    </div>
  )
}
