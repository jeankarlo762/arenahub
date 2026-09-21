import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ClipboardList, Globe, Flame, Trash2, Ticket } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { OrderForm } from '../Bar/OrderForm'
import { OrderDetail } from '../Bar/OrderDetail'
import { PaymentForm } from './PaymentForm'
import type { Booking } from '../../types/booking'
import type { BarOrder } from '../../types/bar'
import * as bookingsApi from '../../api/bookings.api'
import { useAuthStore } from '../../store/auth.store'
import { formatCurrency, BOOKING_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '../../utils/format'
import { formatDate, formatDateTime } from '../../utils/date'
import { errMsg } from '../../utils/apiError'

interface BookingDetailProps {
  open: boolean
  onClose: () => void
  booking: Booking
  onSuccess: () => void
}

function getBookingEndDateTime(booking: Booking): Date {
  return new Date(`${booking.date.slice(0, 10)}T${booking.endTime}:00`)
}

export function BookingDetail({ open, onClose, booking, onSuccess }: BookingDetailProps) {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN'
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [paymentFormOpen, setPaymentFormOpen] = useState(false)
  const [comandaFormOpen, setComandaFormOpen] = useState(false)
  const [comandaDetailOpen, setComandaDetailOpen] = useState(false)
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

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

  function handleComandaCreated(order: BarOrder) {
    setComandaFormOpen(false)
    setCreatedOrderId(order.id)
    setComandaDetailOpen(true)
  }

  const canCancel = booking.status === 'CONFIRMED'
  const isRentalBooking = booking.source === 'RENTAL'
  // Mensalista é cobrado pela mensalidade (Mensalistas), não por ocorrência.
  const canRegisterPayment = booking.status === 'CONFIRMED' && !isRentalBooking
  const canNoShow = booking.status === 'CONFIRMED'
  const canFinish = booking.status === 'CONFIRMED'
  const bookingEnded = new Date() >= getBookingEndDateTime(booking)

  return (
    <>
      <Modal
        open={open && !comandaFormOpen && !comandaDetailOpen}
        onClose={onClose}
        title="Detalhes do Agendamento"
        size="md"
        footer={
          <>
            {isAdmin && !(isRentalBooking && booking.rentalId) && (
              <Button variant="danger" onClick={() => setDeleteConfirmOpen(true)} className="mr-auto">
                <Trash2 size={14} /> Excluir
              </Button>
            )}
            <Button variant="secondary" onClick={onClose}>Fechar</Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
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
            <span className="text-xs text-gray-400 dark:text-gray-500">#{booking.id.slice(-6).toUpperCase()}</span>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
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
              <p className="font-medium text-gray-900 dark:text-gray-100">{booking.startTime} – {booking.endTime}</p>
            </div>
            <div>
              <p className="text-gray-500 dark:text-gray-400 text-xs">Valor</p>
              <p className="font-semibold text-green-700 dark:text-green-400">{formatCurrency(Number(booking.totalPrice))}</p>
              {booking.couponCode && Number(booking.discountAmount) > 0 && (
                <p className="text-xs text-teal-600 dark:text-teal-400">− {formatCurrency(Number(booking.discountAmount))} com cupom</p>
              )}
            </div>
            <div>
              <p className="text-gray-500 dark:text-gray-400 text-xs">Criado em</p>
              <p className="font-medium text-gray-900 dark:text-gray-100">{formatDateTime(booking.createdAt)}</p>
            </div>
          </div>

          <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-2">Cliente</p>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-gray-500 dark:text-gray-400 text-xs">Nome</p>
                <p className="font-medium text-gray-900 dark:text-gray-100">{booking.customerName}</p>
              </div>
              <div>
                <p className="text-gray-500 dark:text-gray-400 text-xs">Telefone</p>
                <p className="font-medium text-gray-900 dark:text-gray-100">{booking.customerPhone}</p>
              </div>
              {booking.customerEmail && (
                <div className="col-span-2">
                  <p className="text-gray-500 dark:text-gray-400 text-xs">Email</p>
                  <p className="font-medium text-gray-900 dark:text-gray-100">{booking.customerEmail}</p>
                </div>
              )}
            </div>
          </div>

          {booking.notes && (
            <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-1">Observações</p>
              <p className="text-sm text-gray-700 dark:text-gray-300">{booking.notes}</p>
            </div>
          )}

          <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-2">Pagamento</p>
            {booking.payment ? (
              <div className="flex items-center justify-between bg-gray-50 dark:bg-gray-800 rounded-lg p-3 text-sm">
                <div>
                  <p className="font-medium text-gray-900 dark:text-gray-100">{formatCurrency(Number(booking.payment.amount))}</p>
                  <p className="text-gray-500 dark:text-gray-400 text-xs">{PAYMENT_METHOD_LABELS[booking.payment.method]}</p>
                </div>
                <Badge label={booking.payment.status === 'PAID' ? 'Pago' : 'Pendente'} status={booking.payment.status} />
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {isRentalBooking ? 'Cobrado pela mensalidade (Mensalistas)' : 'Nenhum pagamento registrado'}
                </p>
                {booking.status !== 'CANCELLED' && (
                  <Button size="sm" onClick={() => setComandaFormOpen(true)}>
                    <ClipboardList size={14} /> Criar comanda
                  </Button>
                )}
              </div>
            )}
          </div>

          {booking.status === 'CONFIRMED' && (
            <div className="border-t border-gray-200 dark:border-gray-700 pt-4 flex gap-2 flex-wrap">
              {canRegisterPayment && (
                <Button size="sm" onClick={() => setPaymentFormOpen(true)}>
                  Registrar Pagamento
                </Button>
              )}
              {canFinish && (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={updatingStatus}
                  disabled={!bookingEnded}
                  title={bookingEnded ? undefined : 'Disponível após o horário de término do agendamento'}
                  onClick={() => changeStatus('COMPLETED')}
                >
                  Concluir Agendamento
                </Button>
              )}
              {canNoShow && (
                <Button variant="secondary" size="sm" loading={updatingStatus} onClick={() => changeStatus('NO_SHOW')}>
                  Não Compareceu
                </Button>
              )}
              {canCancel && (
                <Button variant="danger" size="sm" loading={updatingStatus} onClick={() => setCancelConfirmOpen(true)}>
                  Cancelar
                </Button>
              )}
            </div>
          )}
        </div>
      </Modal>

      <PaymentForm
        open={paymentFormOpen}
        onClose={() => setPaymentFormOpen(false)}
        onSuccess={() => { setPaymentFormOpen(false); onSuccess() }}
        booking={booking}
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