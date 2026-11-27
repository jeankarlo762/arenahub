import { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Receipt, Users, Plus, X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import type { Booking } from '../../types/booking'
import * as bookingsApi from '../../api/bookings.api'
import { formatCurrency, formatPhone } from '../../utils/format'
import { errMsg } from '../../utils/apiError'

// Cobrança da quadra na comanda: todo agendamento gera uma comanda com o valor
// da quadra (aberta no dia do horário), unificada com o consumo do bar. O dono
// pode dividir o valor entre pessoas — cada uma ganha a própria comanda.

const inputClass =
  'w-full h-9 rounded-lg border border-border px-2.5 text-sm bg-surface text-fg outline-none focus:border-primary-500'

// Mesma regra do servidor: centavos que sobram vão para as primeiras pessoas.
function previewShares(total: number, people: number): number[] {
  const cents = Math.round(total * 100)
  const base = Math.floor(cents / people)
  const extra = cents - base * people
  return Array.from({ length: people }, (_, i) => (base + (i < extra ? 1 : 0)) / 100)
}

interface Props {
  /** Agendamento completo (com participantes e orderId). */
  booking: Booking
  onChange: (updated: Booking) => void
  onOpenOrder: (orderId: string) => void
  /** Abre a comanda agora (sem esperar o dia do horário). */
  onOpenNow: () => void
  openingNow?: boolean
}

interface Row { name: string; phone: string }

export function BookingOrderSection({ booking, onChange, onOpenOrder, onOpenNow, openingNow }: Props) {
  const participants = booking.participants ?? []
  const split = participants.length > 0
  const total = Number(booking.totalPrice)
  const ordersOpened = !!booking.orderId || participants.some((p) => p.orderId)
  // A comanda já nasce aberta: dá para dividir com ela aberta. O servidor só
  // recusa se alguma comanda do agendamento já tiver pagamento ou estiver fechada.
  const canEdit = booking.status === 'CONFIRMED' && !booking.payment

  const [editing, setEditing] = useState(false)
  const [rows, setRows] = useState<Row[]>([])
  const [saving, setSaving] = useState(false)
  // Trava síncrona contra clique duplo: o `disabled` do botão só vale depois do
  // próximo render, e dois cliques rápidos mandavam a divisão duas vezes (o 2º
  // falhava e o erro aparecia em dobro).
  const busy = useRef(false)

  function startEdit() {
    const initial: Row[] = split
      ? participants.map((p) => ({ name: p.name, phone: p.phone ?? '' }))
      : [{ name: booking.customerName, phone: booking.customerPhone ?? '' }, { name: '', phone: '' }]
    setRows(initial)
    setEditing(true)
  }

  function setCount(n: number) {
    const count = Math.min(50, Math.max(2, n))
    setRows((cur) => (count > cur.length
      ? [...cur, ...Array.from({ length: count - cur.length }, () => ({ name: '', phone: '' }))]
      : cur.slice(0, count)))
  }

  function patch(i: number, value: Partial<Row>) {
    setRows((cur) => cur.map((r, idx) => (idx === i ? { ...r, ...value } : r)))
  }

  async function save() {
    if (busy.current) return
    if (rows.some((r) => !r.name.trim())) { toast.error('Informe o nome de cada pessoa'); return }
    busy.current = true
    setSaving(true)
    try {
      const updated = await bookingsApi.setBookingSplit(
        booking.id,
        rows.map((r) => ({ name: r.name.trim(), phone: r.phone || null })),
      )
      onChange(updated)
      setEditing(false)
      toast.success('Valor dividido')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao dividir o valor', { id: 'booking-split' })
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  async function undo() {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    try {
      onChange(await bookingsApi.clearBookingSplit(booking.id))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao desfazer a divisão', { id: 'booking-split' })
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const shares = previewShares(total, Math.max(rows.length, 1))

  return (
    <div className="border-t border-border pt-3 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-fg flex items-center gap-1.5">
          <Receipt size={15} /> Comanda da quadra
        </p>
        {canEdit && !editing && (
          <button onClick={startEdit} className="inline-flex items-center gap-1 text-xs font-semibold italic text-link hover:underline">
            <Users size={13} /> {split ? 'Editar divisão' : 'Dividir valor'}
          </button>
        )}
      </div>

      {editing ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-sm text-fg">
            <span>Dividir {formatCurrency(total)} em</span>
            <input
              type="number" min={2} max={50} value={rows.length}
              onChange={(e) => setCount(Number(e.target.value) || 2)}
              className="h-9 w-16 rounded-lg border border-border px-2 text-sm bg-surface text-fg outline-none focus:border-primary-500"
            />
            <span>pessoas</span>
          </div>
          <ul className="flex flex-col gap-2">
            {rows.map((r, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-5 text-xs text-fg-muted shrink-0">{i + 1}.</span>
                <input value={r.name} onChange={(e) => patch(i, { name: e.target.value })} placeholder="Nome" className={inputClass} />
                <input
                  value={r.phone} inputMode="tel" placeholder="WhatsApp (opcional)"
                  onChange={(e) => patch(i, { phone: formatPhone(e.target.value) })} className={`${inputClass} hidden sm:block`}
                />
                <span className="text-xs font-semibold text-fg shrink-0 w-20 text-right">{formatCurrency(shares[i] ?? 0)}</span>
                {rows.length > 2 && (
                  <button onClick={() => setRows((cur) => cur.filter((_, idx) => idx !== i))} title="Remover" className="text-fg-muted hover:text-tone-red-fg shrink-0">
                    <X size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button
            onClick={() => setCount(rows.length + 1)}
            className="self-start inline-flex items-center gap-1 text-xs font-semibold italic text-link hover:underline"
          >
            <Plus size={13} /> Adicionar pessoa
          </button>
          <div className="flex gap-2">
            <Button size="sm" onClick={save} loading={saving}>Salvar divisão</Button>
            <Button size="sm" variant="secondary" onClick={() => setEditing(false)} disabled={saving}>Cancelar</Button>
          </div>
        </div>
      ) : split ? (
        <>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {participants.map((p, i) => (
              <li key={p.id} className="flex items-center gap-2 px-3 py-2">
                <span className="w-6 text-xs text-fg-muted shrink-0">{i + 1}.</span>
                <p className="flex-1 min-w-0 text-sm font-medium text-fg truncate">{p.name}</p>
                <span className="text-xs text-fg shrink-0">{formatCurrency(Number(p.price))}</span>
                {p.orderId ? (
                  <button onClick={() => onOpenOrder(p.orderId as string)} title="Abrir comanda" className="text-link shrink-0">
                    <Receipt size={14} />
                  </button>
                ) : (
                  <span className="w-[14px] shrink-0" />
                )}
              </li>
            ))}
          </ul>
          {canEdit && (
            <button onClick={undo} disabled={saving} className="self-start text-xs font-semibold italic text-fg-muted hover:text-tone-red-fg disabled:opacity-50">
              Desfazer divisão
            </button>
          )}
        </>
      ) : booking.orderId ? (
        <div className="flex items-center justify-between gap-3 text-sm">
          <p className="text-fg">{formatCurrency(total)} lançados na comanda</p>
          <button onClick={() => onOpenOrder(booking.orderId as string)} className="text-xs font-semibold italic text-link hover:underline">
            Abrir comanda
          </button>
        </div>
      ) : (
        <p className="text-sm text-fg-muted">Nenhuma comanda aberta ainda.</p>
      )}

      {!editing && booking.status === 'CONFIRMED' && (split ? participants.some((p) => !p.orderId) : !booking.orderId) && (
        <Button size="sm" className="self-start" onClick={onOpenNow} loading={openingNow}>
          <Receipt size={14} /> {split ? 'Abrir comandas agora' : 'Abrir comanda agora'}
        </Button>
      )}

      {!ordersOpened && booking.status === 'CONFIRMED' && (
        <p className="text-[11px] text-fg-muted">
          {split ? 'A comanda de cada pessoa abre' : 'A comanda abre'} sozinha no dia do horário, com o valor da quadra já lançado. Se o cliente já tiver uma comanda aberta no bar, a quadra entra nela.
        </p>
      )}
    </div>
  )
}
