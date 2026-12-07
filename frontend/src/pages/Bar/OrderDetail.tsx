import { useState, useEffect } from 'react'
import { Plus, Trash2, CheckCircle, XCircle, Minus, RotateCcw } from 'lucide-react'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { SearchableSelect } from '../../components/ui/SearchableSelect'
import type { BarOrder, BarProduct } from '../../types/bar'
import * as barApi from '../../api/bar.api'
import { formatCurrency } from '../../utils/format'
import { METHOD_LABELS } from '../../constants/shared'
import { errMsg } from '../../utils/apiError'
import { useAuthStore } from '../../store/auth.store'

interface OrderDetailProps {
  open: boolean
  onClose: () => void
  orderId: string
  onRefresh: () => void
}

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'bg-tone-green-bg text-tone-green-fg',
  CLOSED: 'bg-primary-soft text-primary-soft-fg',
  CANCELLED: 'bg-tone-red-bg text-tone-red-fg',
}
const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Aberta',
  CLOSED: 'Paga',
  CANCELLED: 'Cancelada',
}

const PAYMENT_METHODS = ['CASH', 'PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'TRANSFER']

export function OrderDetail({ open, onClose, orderId, onRefresh }: OrderDetailProps) {
  const [order, setOrder] = useState<BarOrder | null>(null)
  const [products, setProducts] = useState<BarProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedProductId, setSelectedProductId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [addingItem, setAddingItem] = useState(false)
  const [removingItemId, setRemovingItemId] = useState<string | null>(null)
  const [changingStatus, setChangingStatus] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [payDialog, setPayDialog] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'
  const [selectedPayMethod, setSelectedPayMethod] = useState('CASH')

  // Limpa a comanda anterior a cada abertura: sem isso, a janela podia mostrar (e
  // oferecer excluir) com dados vazios ou de outra comanda enquanto a nova carregava.
  useEffect(() => {
    if (!open) return
    let active = true
    setOrder(null)
    setLoading(true)
    barApi.getOrder(orderId)
      .then((o) => { if (active) setOrder(o) })
      .catch((err) => { if (active) toast.error(errMsg(err) ?? 'Erro ao carregar comanda') })
      .finally(() => { if (active) setLoading(false) })
    barApi.listProducts(true).then(setProducts).catch(() => toast.error('Erro ao carregar produtos'))
    return () => { active = false }
  }, [open, orderId, reloadKey])

  async function handleAddItem() {
    if (!selectedProductId) { toast.error('Selecione um produto'); return }
    setAddingItem(true)
    try {
      const updated = await barApi.addItem(orderId, { productId: selectedProductId, quantity })
      setOrder(updated)
      setSelectedProductId('')
      setQuantity(1)
      onRefresh()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao adicionar item')
    } finally {
      setAddingItem(false)
    }
  }

  async function handleRemoveItem(itemId: string) {
    setRemovingItemId(itemId)
    try {
      const updated = await barApi.removeItem(orderId, itemId)
      setOrder(updated)
      onRefresh()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover item')
    } finally {
      setRemovingItemId(null)
    }
  }

  const remainingToPay = order ? Number(order.total) - Number((order as unknown as { paidAmount?: number }).paidAmount ?? 0) : 0
  const hasPartialPayment = order ? Number((order as unknown as { paidAmount?: number }).paidAmount ?? 0) > 0 : false

  async function handleChangeStatus(status: 'CLOSED' | 'OPEN' | 'CANCELLED', paymentMethod?: string) {
    setChangingStatus(true)
    try {
      const updated = await barApi.updateOrderStatus(orderId, status, paymentMethod)
      setOrder(updated)
      onRefresh()
      const messages: Record<string, string> = {
        CLOSED: 'Comanda marcada como paga',
        OPEN: 'Comanda reaberta',
        CANCELLED: 'Comanda cancelada',
      }
      toast.success(messages[status])
      if (status === 'CLOSED') setPayDialog(false)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar comanda')
    } finally {
      setChangingStatus(false)
      setConfirmCancel(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await barApi.deleteOrder(orderId)
      toast.success('Comanda excluída')
      setConfirmDelete(false)
      onRefresh()
      onClose()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir comanda')
    } finally {
      setDeleting(false)
    }
  }

  const deleteButton = isAdmin && (
    <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={changingStatus}>
      <Trash2 size={15} />
      Excluir
    </Button>
  )

  const isOpen = order?.status === 'OPEN'
  const canEdit = isOpen
  const serviceAmount = Number(order?.serviceAmount ?? 0)
  const isClosed = order?.status === 'CLOSED'

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={order ? `Comanda #${order.number}` : 'Comanda'}
        size="lg"
        footer={
          !order ? (
            // Sem a comanda carregada não há número nem cliente para confirmar: só fechar.
            <Button variant="secondary" onClick={onClose}>Fechar janela</Button>
          ) : order.status === 'CANCELLED' ? (
            <div className="flex flex-wrap gap-2 w-full justify-between">
              <Button variant="secondary" onClick={onClose}>Fechar</Button>
              {deleteButton}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 w-full justify-between">
              <Button variant="secondary" onClick={onClose}>Fechar janela</Button>
              <div className="flex flex-wrap justify-end gap-2">
                {deleteButton}
                {isOpen && (
                  <Button
                    variant="ghost"
                    onClick={() => setConfirmCancel(true)}
                    disabled={changingStatus}
                  >
                    <XCircle size={15} className="text-tone-red-fg" />
                    Cancelar
                  </Button>
                )}
                {isOpen && (
                  <Button onClick={() => { setSelectedPayMethod('CASH'); setPayDialog(true) }} disabled={changingStatus}>
                    <CheckCircle size={15} />
                    Marcar como pago
                  </Button>
                )}
                {isClosed && (
                  <Button
                    variant="secondary"
                    onClick={() => handleChangeStatus('OPEN')}
                    loading={changingStatus}
                  >
                    <RotateCcw size={15} />
                    Reabrir comanda
                  </Button>
                )}
              </div>
            </div>
          )
        }
      >
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner size="lg" className="text-primary-500" />
          </div>
        ) : !order ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm text-fg-muted">Não foi possível carregar a comanda. Verifique a conexão.</p>
            <Button variant="secondary" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
              <RotateCcw size={15} /> Tentar novamente
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* Header */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-border">
              <div className="min-w-0 break-words">
                <p className="text-xl font-bold text-fg">#{order.number}</p>
                <p className="text-fg font-medium">{order.customerName}</p>
                {order.notes && <p className="text-sm text-fg-muted mt-0.5">{order.notes}</p>}
                {order.paymentMethod && (
                  <p className="text-xs text-primary-soft-fg font-medium mt-1">
                    Pago via {METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod}
                  </p>
                )}
              </div>
              <div className="text-right">
                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${STATUS_COLORS[order.status]}`}>
                  {STATUS_LABELS[order.status]}
                </span>
                <p className="text-2xl font-bold text-primary-soft-fg mt-2">{formatCurrency(Number(order.total))}</p>
                {hasPartialPayment && order.status === 'OPEN' && (
                  <div className="mt-1">
                    <p className="text-xs text-fg-muted">Já pago: {formatCurrency(Number((order as unknown as { paidAmount?: number }).paidAmount ?? 0))}</p>
                    <p className="text-sm font-semibold text-primary-soft-fg">Restante: {formatCurrency(remainingToPay)}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Add item */}
            {canEdit && (
              <div className="flex flex-wrap sm:flex-nowrap gap-2 items-end bg-surface-hover rounded-xl p-3">
                <div className="flex-1 basis-full sm:basis-0 min-w-0">
                  <p className="text-xs font-medium text-fg mb-1">Produto</p>
                  <SearchableSelect
                    options={products.map((p) => ({
                      value: p.id,
                      label: `${p.name} — ${formatCurrency(p.price)}${p.stockQuantity === 0 ? ' (Esgotado)' : ''}`,
                      sub: p.category ?? undefined,
                    }))}
                    value={selectedProductId}
                    onChange={setSelectedProductId}
                    placeholder="Buscar produto..."
                  />
                </div>
                <div className="w-32 sm:w-28 shrink-0">
                  <p className="text-xs font-medium text-fg mb-1">Qtd</p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="w-9 sm:w-7 h-9 flex items-center justify-center rounded-lg border border-border bg-surface text-fg-muted hover:bg-surface-hover transition-colors"
                    >
                      <Minus size={13} />
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                      className="w-10 text-center rounded-lg border border-border py-2 text-sm text-fg bg-surface focus:border-primary-500 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => q + 1)}
                      className="w-9 sm:w-7 h-9 flex items-center justify-center rounded-lg border border-border bg-surface text-fg-muted hover:bg-surface-hover transition-colors"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
                <Button onClick={handleAddItem} loading={addingItem} size="sm" className="shrink-0">
                  <Plus size={15} /> Adicionar
                </Button>
              </div>
            )}

            {/* Items list */}
            <div className="flex flex-col gap-0 divide-y divide-divider">
              {order.items.length === 0 && serviceAmount === 0 ? (
                <p className="text-sm text-fg-muted text-center py-6">Nenhum item adicionado ainda</p>
              ) : (
                <>
                  {/* Grade única com subgrid: no celular a coluna Total é `auto` (cabe "R$ 10.000,00"
                      sem invadir o botão de excluir) e continua alinhada entre cabeçalho e linhas. */}
                  <div className="grid grid-cols-[minmax(0,1fr)_40px_auto_32px] sm:grid-cols-[1fr_60px_100px_100px_40px] gap-x-2 sm:gap-x-3 divide-y divide-divider">
                  <div className="col-span-full grid grid-cols-subgrid pb-2 text-xs font-semibold text-fg-muted uppercase tracking-wider">
                    <span>Produto</span>
                    <span className="text-center">Qtd</span>
                    <span className="text-right hidden sm:block">Unit.</span>
                    <span className="text-right whitespace-nowrap">Total</span>
                    <span />
                  </div>
                  {/* Cobrança da quadra / vaga do rotativo (não é produto do bar), já incluída no total. */}
                  {serviceAmount > 0 && (
                    <div className="col-span-full grid grid-cols-subgrid items-center py-3">
                      <div className="min-w-0">
                        {(order.serviceLabel ?? 'Serviço').split(' + ').map((l, i) => (
                          <p key={i} className="text-sm font-medium text-fg break-words">{l}</p>
                        ))}
                        <p className="text-xs text-fg-muted">Agendamento</p>
                      </div>
                      <p className="text-sm text-center text-fg">—</p>
                      <p className="text-sm text-right text-fg hidden sm:block">—</p>
                      <p className="text-sm font-semibold text-right text-fg whitespace-nowrap">{formatCurrency(serviceAmount)}</p>
                      <span />
                    </div>
                  )}
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="col-span-full grid grid-cols-subgrid items-center py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-fg break-words">{item.product.name}</p>
                        {item.product.category && (
                          <p className="text-xs text-fg-muted">{item.product.category}</p>
                        )}
                        <p className="text-xs text-fg-muted sm:hidden">{formatCurrency(Number(item.unitPrice))} un.</p>
                      </div>
                      <p className="text-sm text-center text-fg">{item.quantity}x</p>
                      <p className="text-sm text-right text-fg hidden sm:block">{formatCurrency(Number(item.unitPrice))}</p>
                      <p className="text-sm font-semibold text-right text-fg whitespace-nowrap">{formatCurrency(Number(item.subtotal))}</p>
                      {canEdit ? (
                        <button
                          onClick={() => handleRemoveItem(item.id)}
                          disabled={removingItemId === item.id}
                          className="p-1 text-fg-muted hover:text-tone-red-fg transition-colors flex justify-center"
                        >
                          {removingItemId === item.id ? <Spinner size="sm" /> : <Trash2 size={15} />}
                        </button>
                      ) : <span />}
                    </div>
                  ))}
                  </div>
                  <div className="flex justify-end pt-3">
                    <p className="text-base font-bold text-primary-soft-fg">
                      Total: {formatCurrency(Number(order.total))}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Payment method selection dialog */}
      <Modal
        open={payDialog}
        onClose={() => setPayDialog(false)}
        title="Forma de pagamento"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayDialog(false)} disabled={changingStatus}>Cancelar</Button>
            <Button onClick={() => handleChangeStatus('CLOSED', selectedPayMethod)} loading={changingStatus}>
              <CheckCircle size={15} /> Confirmar pagamento
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-fg-muted">
            Selecione como o cliente pagou a comanda #{order?.number}
            {order && ` — ${formatCurrency(hasPartialPayment ? remainingToPay : Number(order.total))}`}.
            {hasPartialPayment && (
              <span className="block text-xs text-primary-soft-fg mt-1">
                Valor já pago anteriormente: {formatCurrency(Number((order as unknown as { paidAmount?: number }).paidAmount ?? 0))}
              </span>
            )}
          </p>
          <div className="grid grid-cols-1 gap-2">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedPayMethod(m)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 text-left transition-all ${
                  selectedPayMethod === m
                    ? 'border-primary-500 bg-primary-soft text-primary-soft-fg'
                    : 'border-border text-fg hover:bg-surface-hover'
                }`}
              >
                <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  selectedPayMethod === m ? 'border-primary-500 bg-primary-500' : 'border-border'
                }`}>
                  {selectedPayMethod === m && <span className="w-2 h-2 rounded-full bg-surface" />}
                </span>
                <span className="text-sm font-medium">{METHOD_LABELS[m] ?? m}</span>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDelete && !!order}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Excluir comanda"
        message={
          order?.status === 'CLOSED'
            ? `Excluir a comanda #${order.number} de ${order.customerName}? Ela já foi paga: o valor deixa de contar no financeiro. Esta ação não pode ser desfeita.`
            : `Excluir a comanda #${order?.number} de ${order?.customerName}? Os itens voltam ao estoque. Esta ação não pode ser desfeita.`
        }
        confirmLabel="Excluir comanda"
      />

      <ConfirmDialog
        open={confirmCancel && !!order}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => handleChangeStatus('CANCELLED')}
        title="Cancelar comanda"
        message={`Cancelar a comanda #${order?.number} de ${order?.customerName}? Esta ação não pode ser desfeita.`}
        confirmLabel="Cancelar comanda"
      />
    </>
  )
}
