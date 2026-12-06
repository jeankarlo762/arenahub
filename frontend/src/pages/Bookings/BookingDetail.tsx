import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ClipboardList, Globe, Flame, Trash2, Ticket, ArrowRightLeft, Wallet, CheckCircle2, UserX, XCircle, Receipt } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Badge } from '../../components/ui/Badge'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { OrderForm } from '../Bar/OrderForm'
import { OrderDetail } from '../Bar/OrderDetail'
import { PaymentForm } from './PaymentForm'
import { RainIndicator } from '../../components/RainIndicator'
import { useRainForecast } from '../../hooks/useRainForecast'
import { TransferBookingModal } from './TransferBookingModal'
import { RotatingParticipants } from './RotatingParticipants'
import { BookingOrderSection } from './BookingOrderSection'
import type { Booking } from '../../types/booking'
import type { Court } from '../../types/court'
import type { BarOrder } from '../../types/bar'
import * as bookingsApi from '../../api/bookings.api'
import { useAuthStore } from '../../store/auth.store'
import { formatCurrency, BOOKING_STATUS_LABELS, PAYMENT_METHOD_LABELS, displayPhone } from '../../utils/format'
import { formatDate, formatDateTime } from '../../utils/date'
import { errMsg } from '../../utils/apiError'

interface BookingDetailProps {
  open: boolean
  onClose: () => void
  booking: Booking
  onSuccess: () => void
  /** Quadras para a transferência (só administradores veem o ícone de transferir). */
  courts?: Court[]
  /** Recarrega a agenda sem fechar o detalhe (ex.: participante do rotativo). */
  onRefresh?: () => void
}

type Tone = 'blue' | 'green' | 'teal' | 'amber' | 'violet' | 'orange' | 'red'

// Cada ação tem cor própria (sempre visível) para facilitar a identificação.
const TONES: Record<Tone, string> = {
  blue: 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20',
  green: 'text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20',
  teal: 'text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900/20',
  amber: 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20',
  violet: 'text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-900/20',
  orange: 'text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20',
  red: 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20',
}

// Ícone compacto de ação do cabeçalho do card (dica ao passar o mouse).
function IconAction({ label, onClick, tone, disabled, children }: {
  label: string
  onClick: () => void
  tone: Tone
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`p-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent ${TONES[tone]}`}
    >
      {children}
    </button>
  )
}

function getBookingEndDateTime(booking: Booking): Date {
  return new Date(`${booking.date.slice(0, 10)}T${booking.endTime}:00`)
}

export function BookingDetail({ open, onClose, booking, onSuccess, courts = [], onRefresh }: BookingDetailProps) {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [paymentFormOpen, setPaymentFormOpen] = useState(false)
  const [comandaFormOpen, setComandaFormOpen] = useState(false)
  const [comandaDetailOpen, setComandaDetailOpen] = useState(false)
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  // Agendamento completo (participantes do rateio + comanda) e comanda aberta pelo detalhe.
  const [fresh, setFresh] = useState<Booking | null>(null)
  const [viewOrderId, setViewOrderId] = useState<string | null>(null)
  const rainForecast = useRainForecast()

  async function handleDelete() {
    setDeleting(true)
    try {
      await bookingsApi.deleteBooking(booking.id)
      toast.success('Agendamento excluído')
      setDeleteConfirmOpen(false)
      onSuccess()
      onClose()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir agendamento')
    } finally {
      setDeleting(false)
    }
  }

  async function changeStatus(status: string) {
    setUpdatingStatus(true)
    try {
      await bookingsApi.updateBookingStatus(booking.id, status)
      toast.success('Status atualizado')
      onSuccess()
    } catch {
      toast.error('Erro ao atualizar status')
    } finally {
      setUpdatingStatus(false)
    }
  }

  // Quadra cobrada pela comanda: agendamento comum (não mensalista nem rotativo)
  // sem pagamento avulso registrado.
  const billsByOrder = !booking.rotating && booking.source !== 'RENTAL' && !booking.payment
  const loadFresh = useCallback(async () => {
    try {
      setFresh(await bookingsApi.getBooking(booking.id))
    } catch {
      setFresh(null)
    }
  }, [booking.id])
  // Rotativo segue a mesma cobrança: cada pessoa tem a vaga lançada numa comanda
  // (a dela no bar, se já tiver uma aberta). Sem pagamento avulso.
  const rotatingBills = booking.rotating && !booking.payment
  useEffect(() => {
    if (open && (billsByOrder || rotatingBills)) loadFresh()
  }, [open, billsByOrder, rotatingBills, loadFresh])

  const billedByOrder = billsByOrder && !!fresh && (!!fresh.orderId || (fresh.participants?.length ?? 0) > 0)

  // Cobrança da quadra pela comanda: em vez de registrar um pagamento avulso, abre
  // a comanda com o valor da quadra (na comanda aberta do cliente, se ele já tiver
  // uma — unifica com o consumo do bar). Comanda já aberta: só mostra.
  const [openingOrder, setOpeningOrder] = useState(false)
  async function openComanda() {
    if (fresh?.orderId) { setViewOrderId(fresh.orderId); return }
    setOpeningOrder(true)
    try {
      const updated = await bookingsApi.openBookingOrder(booking.id)
      setFresh(updated)
      onRefresh?.()
      if (updated.orderId) setViewOrderId(updated.orderId)
      else toast.success('Comandas abertas para cada pessoa da divisão')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao abrir a comanda')
    } finally {
      setOpeningOrder(false)
    }
  }
  const participantsOrdersOpen = (fresh?.participants?.length ?? 0) > 0 && fresh!.participants!.every((p) => !!p.orderId)
  // Rotativo: inscritos que ainda estão sem comanda (o botão some quando todos têm).
  const rotatingPending = (fresh?.participants ?? []).filter((p) => !p.orderId).length
  const [rotatingRefresh, setRotatingRefresh] = useState(0)
  async function openRotatingOrders() {
    setOpeningOrder(true)
    try {
      setFresh(await bookingsApi.openBookingOrder(booking.id))
      setRotatingRefresh((k) => k + 1)
      onRefresh?.()
      toast.success('Comandas abertas: a vaga de cada pessoa foi lançada')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao abrir as comandas')
    } finally {
      setOpeningOrder(false)
    }
  }

  function handleComandaCreated(order: BarOrder) {
    setComandaFormOpen(false)
    setCreatedOrderId(order.id)
    setComandaDetailOpen(true)
  }

  const canCancel = booking.status === 'CONFIRMED'
  const isRentalBooking = booking.source === 'RENTAL'
  // Mensalista é cobrado pela mensalidade (Mensalistas), não por ocorrência.
  const canRegisterPayment = booking.status === 'CONFIRMED' && !isRentalBooking && !billedByOrder
  const canNoShow = booking.status === 'CONFIRMED'
  const canFinish = booking.status === 'CONFIRMED'
  const bookingEnded = new Date() >= getBookingEndDateTime(booking)
  const canTransfer = isAdmin && booking.status === 'CONFIRMED'
  const canDelete = isAdmin && !(isRentalBooking && booking.rentalId)
  // Comanda avulsa só onde a quadra não gera comanda sozinha (mensalista e rotativo).
  const canCreateComanda = !billsByOrder && !booking.payment && booking.status !== 'CANCELLED'
  const isConfirmed = booking.status === 'CONFIRMED'

  const headerActions = (
    <>
      {canCreateComanda && (
        <IconAction label="Criar comanda" tone="blue" onClick={() => setComandaFormOpen(true)}>
          <ClipboardList size={18} />
        </IconAction>
      )}
      {isConfirmed && billsByOrder && !participantsOrdersOpen && (
        <IconAction label={fresh?.orderId ? 'Abrir comanda' : 'Abrir comanda (valor da quadra + consumo do bar)'} tone="green" disabled={openingOrder || !fresh} onClick={openComanda}>
          <Receipt size={18} />
        </IconAction>
      )}
      {isConfirmed && rotatingBills && rotatingPending > 0 && (
        <IconAction label={`Abrir comandas dos participantes (${rotatingPending} sem comanda)`} tone="green" disabled={openingOrder} onClick={openRotatingOrders}>
          <Receipt size={18} />
        </IconAction>
      )}
      {isConfirmed && canRegisterPayment && !billsByOrder && !booking.rotating && (
        <IconAction label="Registrar pagamento" tone="green" onClick={() => setPaymentFormOpen(true)}>
          <Wallet size={18} />
        </IconAction>
      )}
      {isConfirmed && canFinish && (
        <IconAction
          label={bookingEnded ? 'Concluir agendamento' : 'Concluir (disponível após o horário de término)'}
          tone="teal"
          disabled={!bookingEnded || updatingStatus}
          onClick={() => changeStatus('COMPLETED')}
        >
          <CheckCircle2 size={18} />
        </IconAction>
      )}
      {isConfirmed && canNoShow && (
        <IconAction label="Não compareceu" tone="amber" disabled={updatingStatus} onClick={() => changeStatus('NO_SHOW')}>
          <UserX size={18} />
        </IconAction>
      )}
      {canTransfer && (
        <IconAction label="Transferir para outra quadra" tone="violet" onClick={() => setTransferOpen(true)}>
          <ArrowRightLeft size={18} />
        </IconAction>
      )}
      {isConfirmed && canCancel && (
        <IconAction label="Cancelar agendamento" tone="orange" disabled={updatingStatus} onClick={() => setCancelConfirmOpen(true)}>
          <XCircle size={18} />
        </IconAction>
      )}
      {canDelete && (
        <IconAction label="Excluir agendamento" tone="red" onClick={() => setDeleteConfirmOpen(true)}>
          <Trash2 size={18} />
        </IconAction>
      )}
      <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" aria-hidden />
    </>
  )

  return (
    <>
      <Modal
        open={open && !comandaFormOpen && !comandaDetailOpen && !transferOpen && !viewOrderId}
        onClose={onClose}
        title="Detalhes do Agendamento"
        size="md"
        headerActions={headerActions}
      >
        <div className="flex flex-col gap-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <Badge label={BOOKING_STATUS_LABELS[booking.status]} status={booking.status} />
              {isRentalBooking && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 border border-dashed border-gray-400 px-2 py-0.5 rounded-full">
                  Mensalista
                </span>
              )}
              {booking.source === 'PUBLIC' && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 px-2 py-0.5 rounded-full">
                  <Globe size={11} /> Link público
                </span>
              )}
              {booking.premium && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 px-2 py-0.5 rounded-full">
                  <Flame size={11} /> {booking.periodLabel ?? 'Horário mais desejado'}
                </span>
              )}
              {booking.couponCode && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/20 border border-teal-300 dark:border-teal-700 px-2 py-0.5 rounded-full">
                  <Ticket size={11} /> Cupom {booking.couponCode}
                </span>
              )}
            </div>
            <span className="text-xs text-gray-400 dark:text-gray-500 shrink-0">#{booking.id.slice(-6).toUpperCase()}</span>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <p className="text-gray-500 dark:text-gray-400 text-xs">Quadra</p>
              <p className="font-medium text-gray-900 dark:text-gray-100">{booking.court?.name ?? '—'}</p>
            </div>
            <div>
              <p className="text-gray-500 dark:text-gray-400 text-xs">Data</p>
              <p className="font-medium text-gray-900 dark:text-gray-100">{formatDate(booking.date)}</p>
            </div>
            <div>
              <p className="text-gray-500 dark:text-gray-400 text-xs">Horário</p>
              <p className="font-medium text-gray-900 dark:text-gray-100 flex items-center gap-2">
                {booking.startTime} – {booking.endTime}
                <RainIndicator forecast={rainForecast} date={booking.date} startTime={booking.startTime} endTime={booking.endTime} />
              </p>
            </div>
            <div>
              <p className="text-gray-500 dark:text-gray-400 text-xs">Valor</p>
              <p className="font-semibold text-green-700 dark:text-green-400">{formatCurrency(Number(booking.totalPrice))}</p>
              {booking.couponCode && Number(booking.discountAmount) > 0 && (
                <p className="text-xs text-teal-600 dark:text-teal-400">− {formatCurrency(Number(booking.discountAmount))} com cupom</p>
              )}
            </div>
          </div>

          {booking.rotating && (
            <RotatingParticipants
              booking={booking}
              onChange={() => { loadFresh(); onRefresh?.() }}
              onOpenOrder={setViewOrderId}
              refreshKey={rotatingRefresh}
            />
          )}

          {!booking.rotating && <div className="border-t border-gray-200 dark:border-gray-700 pt-3 text-sm">
            <p className="font-medium text-gray-900 dark:text-gray-100">{booking.customerName}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {[displayPhone(booking.customerPhone), booking.customerEmail].filter(Boolean).join(' · ') || '—'}
            </p>
            {booking.notes && (
              <p className="text-xs text-gray-600 dark:text-gray-300 mt-2 italic">“{booking.notes}”</p>
            )}
          </div>}

          {billsByOrder && booking.status !== 'CANCELLED' && fresh && (
            <BookingOrderSection
              booking={fresh}
              onChange={(updated) => { setFresh(updated); onRefresh?.() }}
              onOpenOrder={setViewOrderId}
              onOpenNow={openComanda}
              openingNow={openingOrder}
            />
          )}

          {!booking.rotating && <div className="border-t border-gray-200 dark:border-gray-700 pt-3 flex items-center justify-between gap-3 text-sm">
            {booking.payment ? (
              <>
                <div>
                  <p className="font-medium text-gray-900 dark:text-gray-100">{formatCurrency(Number(booking.payment.amount))}</p>
                  <p className="text-gray-500 dark:text-gray-400 text-xs">{PAYMENT_METHOD_LABELS[booking.payment.method]}</p>
                </div>
                <Badge label={booking.payment.status === 'PAID' ? 'Pago' : 'Pendente'} status={booking.payment.status} />
              </>
            ) : (
              <p className="text-gray-500 dark:text-gray-400">
                {isRentalBooking ? 'Cobrado pela mensalidade (Mensalistas)' : billedByOrder ? 'Cobrado na comanda' : 'Nenhum pagamento registrado'}
              </p>
            )}
          </div>}

          <p className="text-[11px] text-gray-400 dark:text-gray-500 -mt-2">Criado em {formatDateTime(booking.createdAt)}</p>
        </div>
      </Modal>

      <PaymentForm
        open={paymentFormOpen}
        onClose={() => setPaymentFormOpen(false)}
        onSuccess={() => { setPaymentFormOpen(false); onSuccess() }}
        booking={booking}
      />

      <TransferBookingModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        onSuccess={() => { setTransferOpen(false); onSuccess() }}
        booking={booking}
        courts={courts}
      />

      <ConfirmDialog
        open={cancelConfirmOpen}
        onClose={() => setCancelConfirmOpen(false)}
        onConfirm={() => { setCancelConfirmOpen(false); changeStatus('CANCELLED') }}
        title="Cancelar agendamento"
        message="Tem certeza que deseja cancelar este agendamento? Essa ação não pode ser desfeita."
        confirmLabel="Cancelar Agendamento"
        loading={updatingStatus}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Excluir agendamento"
        message="Excluir este agendamento apaga o registro (e o pagamento vinculado, se houver) permanentemente. Essa ação não pode ser desfeita."
        confirmLabel="Excluir"
        loading={deleting}
      />

      {/* Comanda da quadra (aberta no dia) vista pelo detalhe do agendamento */}
      {viewOrderId && (
        <OrderDetail
          open
          onClose={() => { setViewOrderId(null); loadFresh(); onSuccess() }}
          orderId={viewOrderId}
          onRefresh={onSuccess}
        />
      )}

      {/* Step 1: Define número e cliente da comanda */}
      <OrderForm
        open={comandaFormOpen}
        onClose={() => setComandaFormOpen(false)}
        onSuccess={handleComandaCreated}
        order={undefined}
      />

      {/* Step 2 + 3: Adicionar itens e selecionar forma de pagamento */}
      {createdOrderId && (
        <OrderDetail
          open={comandaDetailOpen}
          onClose={() => {
            setComandaDetailOpen(false)
            setCreatedOrderId(null)
            onSuccess()
            navigate('/comandas')
          }}
          orderId={createdOrderId}
          onRefresh={onSuccess}
        />
      )}
    </>
  )
}