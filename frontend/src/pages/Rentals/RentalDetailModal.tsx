import { useState, useEffect, useCallback } from 'react'
import { MapPin, Phone, User, CreditCard, X, Check } from 'lucide-react'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { formatCurrency, displayPhone } from '../../utils/format'
import type { Rental, RentalPayment } from '../../types/rental'
import * as rentalsApi from '../../api/rentals.api'
import { errMsg } from '../../utils/apiError'
import { METHOD_LABELS } from '../../constants/shared'
import { scheduleGroups } from '../../utils/rentalSchedule'

interface RentalDetailModalProps {
  open: boolean
  onClose: () => void
  rental: Rental | null
}

function formatChipLabel(dateStr: string, frequency: string | null | undefined): string {
  const d = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T12:00:00')
  if (frequency === 'DAILY') {
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
  }
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

export function RentalDetailModal({ open, onClose, rental }: RentalDetailModalProps) {
  const [payments, setPayments] = useState<RentalPayment[]>([])
  const [loading, setLoading] = useState(false)
  const [confirming, setConfirming] = useState<RentalPayment | null>(null)
  const [unconfirming, setUnconfirming] = useState<RentalPayment | null>(null)
  const [toggling, setToggling] = useState<string | null>(null)

  const loadPayments = useCallback(async () => {
    if (!rental) return
    setLoading(true)
    try {
      setPayments(await rentalsApi.listRentalPayments(rental.id))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao carregar pagamentos')
    } finally {
      setLoading(false)
    }
  }, [rental])

  useEffect(() => {
    if (open && rental) loadPayments()
    else { setPayments([]); setConfirming(null); setUnconfirming(null) }
  }, [open, rental, loadPayments])

  async function handleConfirmPay() {
    if (!rental || !confirming) return
    setToggling(confirming.id)
    try {
      const updated = await rentalsApi.toggleRentalPayment(rental.id, confirming.id, true)
      setPayments(prev => prev.map(x => x.id === confirming.id ? { ...x, ...updated } : x))
      setConfirming(null)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao registrar pagamento')
    } finally {
      setToggling(null)
    }
  }

  async function handleConfirmUnpay() {
    if (!rental || !unconfirming) return
    setToggling(unconfirming.id)
    try {
      const updated = await rentalsApi.toggleRentalPayment(rental.id, unconfirming.id, false)
      setPayments(prev => prev.map(x => x.id === unconfirming.id ? { ...x, ...updated } : x))
      setUnconfirming(null)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar pagamento')
    } finally {
      setToggling(null)
    }
  }

  if (!rental) return null

  const paid = payments.filter(p => p.status === 'PAID')
  const pending = payments.filter(p => p.status === 'PENDING')
  const totalPaid = paid.reduce((s, p) => s + Number(p.amount), 0)
  const totalPending = pending.reduce((s, p) => s + Number(p.amount), 0)

  return (
    <Modal open={open} onClose={onClose} title="Detalhes do Mensalista" size="lg">
      <div className="flex flex-col gap-5">

        {/* Tenant info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex items-center gap-3 bg-surface-hover rounded-xl px-4 py-3">
            <User size={16} className="text-primary-500 shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wide">Locatário</p>
              <p className="text-sm font-semibold text-fg truncate">{rental.clientName}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 bg-surface-hover rounded-xl px-4 py-3">
            <Phone size={16} className="text-primary-500 shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wide">Telefone</p>
              <p className="text-sm font-semibold text-fg">{displayPhone(rental.clientPhone) || '—'}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 bg-surface-hover rounded-xl px-4 py-3">
            <MapPin size={16} className="text-primary-500 shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wide">Quadra</p>
              <p className="text-sm font-semibold text-fg">{rental.court?.name ?? '—'}</p>
              {scheduleGroups(rental.weekdays, rental.slots).map((g, i) => (
                <p key={i} className="text-xs text-fg-muted">
                  <span className="font-semibold">{g.days}:</span> {g.slots.map((s) => `${s.startTime}–${s.endTime}`).join(', ')}
                </p>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3 bg-surface-hover rounded-xl px-4 py-3">
            <CreditCard size={16} className="text-primary-500 shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wide">Pagamento</p>
              <p className="text-sm font-semibold text-fg">
                {rental.paymentFrequency === 'DAILY' ? 'Diário' : 'Mensal'}
                {rental.paymentMethod ? ` · ${METHOD_LABELS[rental.paymentMethod] ?? rental.paymentMethod}` : ''}
              </p>
              {rental.paymentFrequency !== 'DAILY' && rental.paymentDay && (
                <p className="text-xs text-fg-muted">Vence dia {rental.paymentDay}</p>
              )}
            </div>
          </div>
        </div>

        {/* Totals */}
        <div className="flex gap-3">
          <div className="flex-1 bg-tone-green-bg border border-border rounded-xl px-4 py-3">
            <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wide mb-0.5">Pago</p>
            <p className="text-lg font-bold text-tone-green-fg">{formatCurrency(totalPaid)}</p>
            <p className="text-xs text-fg-muted">{paid.length} parcela{paid.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="flex-1 bg-tone-red-bg border border-border rounded-xl px-4 py-3">
            <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wide mb-0.5">Pendente</p>
            <p className="text-lg font-bold text-tone-red-fg">{formatCurrency(totalPending)}</p>
            <p className="text-xs text-fg-muted">{pending.length} parcela{pending.length !== 1 ? 's' : ''}</p>
          </div>
        </div>

        {/* Confirmation banner */}
        {confirming && (
          <div className="bg-primary-soft border border-border rounded-xl px-4 py-4 flex flex-col gap-3">
            <p className="text-sm font-semibold text-primary-soft-fg">Confirmar pagamento?</p>
            <p className="text-sm text-primary-soft-fg">
              Parcela <strong>{formatChipLabel(confirming.dueDate, rental.paymentFrequency)}</strong> — <strong>{formatCurrency(Number(confirming.amount))}</strong>
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => setConfirming(null)}
                className="flex-1"
              >
                Cancelar
              </Button>
              <Button
                onClick={handleConfirmPay}
                loading={toggling === confirming.id}
                className="flex-1 !bg-tone-green-solid hover:brightness-110"
              >
                <Check size={14} /> Confirmar pagamento
              </Button>
            </div>
          </div>
        )}

        {/* Unpay confirmation banner */}
        {unconfirming && (
          <div className="bg-tone-red-bg border border-border rounded-xl px-4 py-4 flex flex-col gap-3">
            <p className="text-sm font-semibold text-tone-red-fg">Desfazer pagamento?</p>
            <p className="text-sm text-tone-red-fg">
              Parcela <strong>{formatChipLabel(unconfirming.dueDate, rental.paymentFrequency)}</strong> — <strong>{formatCurrency(Number(unconfirming.amount))}</strong> voltará para pendente.
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => setUnconfirming(null)}
                className="flex-1"
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmUnpay}
                loading={toggling === unconfirming.id}
                className="flex-1"
              >
                <X size={14} /> Desfazer pagamento
              </Button>
            </div>
          </div>
        )}

        {/* Payment chips */}
        <div>
          <p className="text-sm font-semibold text-fg mb-3">Pagamentos</p>

          {loading ? (
            <div className="flex justify-center py-6"><Spinner size="md" className="text-primary-500" /></div>
          ) : payments.length === 0 ? (
            <p className="text-sm text-fg-muted text-center py-6">Nenhum pagamento gerado</p>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-72 overflow-y-auto py-1">
              {payments.map((p) => {
                const isPaid = p.status === 'PAID'
                const isThisToggling = toggling === p.id
                const isConfirming = confirming?.id === p.id
                const isUnconfirming = unconfirming?.id === p.id

                return (
                  <button
                    key={p.id}
                    onClick={() => {
                      if (isThisToggling) return
                      if (isPaid) {
                        setUnconfirming(isUnconfirming ? null : p)
                      } else {
                        setConfirming(isConfirming ? null : p)
                      }
                    }}
                    title={isPaid ? 'Clique para desfazer o pagamento' : 'Clique para confirmar pagamento'}
                    className={`flex flex-col items-center px-3 py-2 rounded-xl text-xs font-bold border-2 transition-all select-none min-w-[60px] ${
                      isConfirming
                        ? 'bg-primary-soft border-primary-500 text-primary-soft-fg scale-105 shadow-md'
                        : isUnconfirming
                        ? 'bg-tone-red-bg border-tone-red-solid text-tone-red-fg scale-105 shadow-md'
                        : isPaid
                        ? 'bg-tone-green-bg border-transparent text-tone-green-fg hover:brightness-95'
                        : 'bg-tone-red-bg border-transparent text-tone-red-fg hover:brightness-95 hover:scale-105'
                    }`}
                  >
                    {isThisToggling ? (
                      <Spinner size="sm" className={isPaid ? 'text-tone-green-fg' : 'text-tone-red-fg'} />
                    ) : isPaid ? (
                      <Check size={12} className="mb-0.5 text-tone-green-fg" />
                    ) : (
                      <X size={12} className="mb-0.5 text-tone-red-fg" />
                    )}
                    <span>{formatChipLabel(p.dueDate, rental.paymentFrequency)}</span>
                    <span className="text-[10px] font-normal opacity-75 mt-0.5">
                      {formatCurrency(Number(p.amount))}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

      </div>
    </Modal>
  )
}
