import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { Plus, Search, History, Trash2, Minus, CheckCircle, Receipt, ExternalLink, Package, X, BarChart3 } from 'lucide-react'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import type { BarOrder, BarProduct } from '../../types/bar'
import * as barApi from '../../api/bar.api'
import { formatCurrency } from '../../utils/format'
import { formatDate } from '../../utils/date'
import { errMsg } from '../../utils/apiError'
import { cn } from '../../utils/cn'
import { filterProducts, includesText } from '../../utils/search'
import toast from 'react-hot-toast'
import { METHOD_LABELS } from '../../constants/shared'

import { OrderDetail } from '../Bar/OrderDetail'
import { OrderForm } from '../Bar/OrderForm'
import { OrdersReportModal } from './OrdersReportModal'
import { AdjustmentEditor } from './AdjustmentEditor'

const PAYMENT_METHODS = ['CASH', 'PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'TRANSFER']

export default function ComandasPage() {
  const [openOrders, setOpenOrders] = useState<BarOrder[]>([])
  const [closedOrders, setClosedOrders] = useState<BarOrder[]>([])
  const [products, setProducts] = useState<BarProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [clearing, setClearing] = useState(false)

  // Caixa
  const [ticket, setTicket] = useState<BarOrder | null>(null)
  const [category, setCategory] = useState('Todos')
  // Busca de produto do painel Produtos (separada da busca de comandas do topo).
  const [productQuery, setProductQuery] = useState('')
  const productSearchRef = useRef<HTMLInputElement>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [payMethod, setPayMethod] = useState('CASH')
  const [paying, setPaying] = useState(false)
  // Valor a receber agora — vazio = o saldo inteiro (fecha a comanda).
  const [receiveAmount, setReceiveAmount] = useState('')
  // Acréscimo/desconto em R$ no valor final.
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjusting, setAdjusting] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)

  // `silent`: atualização em segundo plano, sem spinner por cima da tela.
  const load = useCallback(async (silent?: unknown) => {
    if (silent !== true) setLoading(true)
    try {
      const [open, closed] = await Promise.all([
        barApi.listOrders('OPEN'),
        barApi.listOrders('CLOSED'),
      ])
      setOpenOrders(open)
      setClosedOrders(closed)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])
  // Comandas abertas ou fechadas no bar ou em outro caixa aparecem sozinhas.
  useLiveRefresh(() => load(true), { interval: 20_000, enabled: !formOpen })
  useEffect(() => {
    barApi.listProducts(true).then(setProducts).catch(() => toast.error('Erro ao carregar produtos'))
  }, [])

  // Recarrega o ticket sempre que a comanda selecionada muda
  useEffect(() => {
    if (!selectedOrderId) { setTicket(null); return }
    let cancelled = false
    barApi.getOrder(selectedOrderId)
      .then((o) => { if (!cancelled) setTicket(o) })
      .catch((err) => { if (!cancelled) toast.error(errMsg(err) ?? 'Erro ao carregar comanda') })
    return () => { cancelled = true }
  }, [selectedOrderId])

  // Sincroniza o ticket com a lista (total/itens) após alterações
  async function refreshList() {
    try {
      const open = await barApi.listOrders('OPEN')
      setOpenOrders(open)
    } catch { /* ignore */ }
  }

  function openDetail(orderId: string) {
    setSelectedOrderId(orderId)
    setDetailOpen(true)
  }

  function openNew() {
    setFormOpen(true)
  }

  function hasPartialPayment(o: BarOrder): boolean {
    return Number(o.paidAmount ?? 0) > 0
  }

  const ordersToClear = openOrders.filter((o) => !hasPartialPayment(o))
  const partialOrdersCount = openOrders.length - ordersToClear.length

  async function handleClearAll() {
    setClearing(true)
    try {
      const results = await Promise.allSettled(ordersToClear.map((o) => barApi.updateOrderStatus(o.id, 'CANCELLED')))
      const failed = results.filter((r) => r.status === 'rejected').length
      if (failed > 0) {
        toast.error(`${failed} comanda(s) não puderam ser removidas`)
      } else {
        toast.success('Comandas removidas')
      }
      setConfirmClear(false)
      setSelectedOrderId(null)
    } finally {
      setClearing(false)
      load()
    }
  }

  // ── Ações do ticket ──
  const ticketOpen = ticket?.status === 'OPEN'
  const ticketPaid = Number(ticket?.paidAmount ?? 0)
  const ticketTotal = Number(ticket?.total ?? 0)
  const ticketAdjustment = Number(ticket?.adjustment ?? 0)
  const ticketServiceAmount = Number(ticket?.serviceAmount ?? 0)
  const ticketItemsTotal = Math.round((ticketTotal - ticketAdjustment - ticketServiceAmount) * 100) / 100
  const ticketRemaining = Math.max(0, Math.round((ticketTotal - ticketPaid) * 100) / 100)
  const receiveValue = receiveAmount.trim() === '' ? ticketRemaining : Number(receiveAmount.replace(',', '.'))
  const receiveIsFull = Math.round(receiveValue * 100) >= Math.round(ticketRemaining * 100)

  // Trocar de comanda limpa o valor digitado e o editor de ajuste.
  useEffect(() => {
    setReceiveAmount('')
    setAdjustOpen(false)
  }, [ticket?.id])

  async function addProduct(product: BarProduct, qty = 1): Promise<boolean> {
    if (!ticket || !ticketOpen) { toast.error('Selecione uma comanda aberta'); return false }
    setBusyKey(`p:${product.id}`)
    try {
      const updated = await barApi.addItem(ticket.id, { productId: product.id, quantity: qty })
      setTicket(updated)
      refreshList()
      return true
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao adicionar item')
      return false
    } finally {
      setBusyKey(null)
    }
  }

  // Enter na busca de produto com 1 só resultado: lança na comanda, limpa e volta o foco.
  async function addFromSearch() {
    if (!productQuery.trim() || busyKey) return
    if (visibleProducts.length !== 1) return
    const [only] = visibleProducts
    if (only.stockQuantity === 0) { toast.error(`${only.name} está esgotado`); return }
    if (await addProduct(only)) {
      setProductQuery('')
      productSearchRef.current?.focus()
    }
  }

  async function removeItem(itemId: string) {
    if (!ticket) return
    setBusyKey(`i:${itemId}`)
    try {
      const updated = await barApi.removeItem(ticket.id, itemId)
      setTicket(updated)
      refreshList()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover item')
    } finally {
      setBusyKey(null)
    }
  }

  // A API só remove o item inteiro: para decrementar, remove e re-adiciona com qty-1.
  async function decrementItem(itemId: string, productId: string, quantity: number) {
    if (!ticket) return
    if (quantity <= 1) return removeItem(itemId)
    setBusyKey(`i:${itemId}`)
    try {
      await barApi.removeItem(ticket.id, itemId)
      const updated = await barApi.addItem(ticket.id, { productId, quantity: quantity - 1 })
      setTicket(updated)
      refreshList()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar item')
      barApi.getOrder(ticket.id).then(setTicket).catch(() => {})
    } finally {
      setBusyKey(null)
    }
  }

  // Recebe o valor digitado (ou o saldo inteiro). Pagamento parcial deixa a
  // comanda aberta com o restante; quando o saldo zera, ela fecha sozinha.
  async function receive() {
    if (!ticket) return
    if (!receiveValue || isNaN(receiveValue) || receiveValue <= 0) { toast.error('Informe o valor recebido'); return }
    if (Math.round(receiveValue * 100) > Math.round(ticketRemaining * 100)) {
      toast.error(`O valor passa do restante (${formatCurrency(ticketRemaining)})`)
      return
    }
    setPaying(true)
    try {
      const updated = await barApi.addPayment(ticket.id, receiveValue, payMethod)
      if (updated.status === 'CLOSED') {
        toast.success(`Comanda #${updated.number} paga e fechada`)
        setSelectedOrderId(null)
        setPayMethod('CASH')
        load()
      } else {
        const left = Math.max(0, Number(updated.total) - Number(updated.paidAmount ?? 0))
        toast.success(`Recebido ${formatCurrency(receiveValue)} — restam ${formatCurrency(left)}`)
        setTicket(updated)
        setReceiveAmount('')
        refreshList()
      }
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao registrar o recebimento')
    } finally {
      setPaying(false)
    }
  }

  async function undoPayment(transactionId: string) {
    if (!ticket) return
    setBusyKey(`t:${transactionId}`)
    try {
      const updated = await barApi.removePayment(ticket.id, transactionId)
      setTicket(updated)
      refreshList()
      toast.success('Recebimento desfeito')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao desfazer o recebimento')
    } finally {
      setBusyKey(null)
    }
  }

  async function saveAdjustment(value: number) {
    if (!ticket) return
    setAdjusting(true)
    try {
      const updated = await barApi.setAdjustment(ticket.id, value)
      setTicket(updated)
      refreshList()
      setAdjustOpen(false)
      toast.success(value === 0 ? 'Ajuste removido' : value > 0 ? 'Acréscimo aplicado' : 'Desconto aplicado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao aplicar o ajuste')
    } finally {
      setAdjusting(false)
    }
  }

  // ── Derivados ──

  const searchNum = search.trim().toLowerCase()
  function matchesSearch(o: BarOrder): boolean {
    if (!searchNum) return true
    return includesText(o.customerName, searchNum) || String(o.number).includes(searchNum)
  }
  // A comanda selecionada continua na lista mesmo se não bater com a busca.
  const filteredOpen = openOrders.filter((o) => o.id === selectedOrderId || matchesSearch(o))
  const filteredClosed = closedOrders.filter(matchesSearch)

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const p of products) set.add(p.category || 'Sem categoria')
    return ['Todos', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))]
  }, [products])
  const visibleProducts = filterProducts(products, category, productQuery)

  const qtyByProduct = new Map<string, number>()
  for (const it of ticket?.items ?? []) qtyByProduct.set(it.productId, (qtyByProduct.get(it.productId) ?? 0) + it.quantity)

  return (
    <Layout title="Comandas">
      <div className="flex flex-col gap-5">
        {/* Toolbar */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-36">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar comanda por nome ou número..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 h-[38px] text-sm not-italic rounded-lg border border-border bg-surface text-fg placeholder:text-fg-muted focus:border-orange-500 focus:ring-1 focus:ring-orange-400 outline-none"
            />
          </div>
          {openOrders.length > 0 && (
            <Button variant="secondary" onClick={() => setConfirmClear(true)}>
              <Trash2 size={16} /> Remover todas
            </Button>
          )}
          <Button variant="secondary" onClick={() => setReportOpen(true)}>
            <BarChart3 size={16} /> Relatório
          </Button>
          <Button onClick={openNew}>
            <Plus size={16} /> Nova comanda
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_340px] gap-4 items-start">
              {/* ── Coluna 1: comandas abertas ── */}
              <section className="bg-surface border border-border rounded-xl shadow-card flex flex-col lg:max-h-[calc(100vh-190px)]">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <h2 className="text-base font-bold italic text-fg">Abertas</h2>
                  <Badge label={String(openOrders.length)} variant="orange" />
                </div>
                <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5 min-h-[120px]">
                  {filteredOpen.length === 0 ? (
                    <p className="text-sm text-fg-muted text-center py-8">
                      {searchNum ? `Nenhuma comanda em aberto para "${search}"` : 'Nenhuma comanda aberta'}
                    </p>
                  ) : (
                    filteredOpen.map((o) => (
                      <button
                        key={o.id}
                        onClick={() => setSelectedOrderId(o.id)}
                        className={cn(
                          'w-full text-left rounded-[10px] px-3 py-2.5 border transition-colors flex items-center gap-3',
                          selectedOrderId === o.id
                            ? 'border-orange-500 bg-primary-soft'
                            : 'border-transparent bg-surface-hover hover:border-border',
                        )}
                      >
                        <span className="w-9 h-9 rounded-lg bg-surface border border-border flex items-center justify-center text-sm font-extrabold italic text-fg shrink-0">
                          {o.number}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold text-fg truncate">{o.customerName}</span>
                          <span className="block text-xs text-fg-muted">
                            {o.items.length} {o.items.length === 1 ? 'item' : 'itens'}
                            {Number(o.adjustment ?? 0) !== 0 && (
                              <span className={cn('ml-1.5 font-semibold', Number(o.adjustment) > 0 ? 'text-tone-amber-fg' : 'text-tone-green-fg')}>
                                {Number(o.adjustment) > 0 ? '+ acréscimo' : '− desconto'}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="text-sm font-bold italic text-fg shrink-0">{formatCurrency(Number(o.total))}</span>
                      </button>
                    ))
                  )}
                </div>
              </section>

              {/* ── Coluna 2: produtos ── */}
              <section className="bg-surface border border-border rounded-xl shadow-card flex flex-col lg:max-h-[calc(100vh-190px)]">
                <div className="px-4 py-3 border-b border-border flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold italic text-fg shrink-0">Produtos</h2>
                    {!ticket && <span className="text-xs text-fg-muted text-right min-w-0">Selecione uma comanda para lançar itens</span>}
                  </div>
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
                    <input
                      ref={productSearchRef}
                      type="search"
                      inputMode="search"
                      enterKeyHint="done"
                      autoComplete="off"
                      aria-label="Buscar produto"
                      placeholder="Buscar produto..."
                      value={productQuery}
                      onChange={(e) => setProductQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); addFromSearch() }
                        if (e.key === 'Escape') setProductQuery('')
                      }}
                      className="w-full pl-8 pr-8 h-[38px] text-sm not-italic rounded-lg border border-border bg-surface text-fg placeholder:text-fg-muted focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none [&::-webkit-search-cancel-button]:hidden"
                    />
                    {productQuery && (
                      <button
                        type="button"
                        aria-label="Limpar busca de produto"
                        onClick={() => { setProductQuery(''); productSearchRef.current?.focus() }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-fg-muted hover:text-fg"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    {categories.map((c) => (
                      <button
                        key={c}
                        onClick={() => setCategory(c)}
                        className={cn(
                          'px-3 h-8 rounded-full text-xs font-semibold italic transition-colors',
                          category === c
                            ? 'bg-fg text-background'
                            : 'bg-surface-hover text-fg-muted hover:text-fg',
                        )}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-3 min-h-[160px]">
                  {visibleProducts.length === 0 ? (
                    <div className="text-center py-12 text-fg-muted">
                      <Package size={40} className="mx-auto mb-2 opacity-40" />
                      <p className="text-sm">
                        {productQuery.trim() ? `Nenhum produto encontrado para "${productQuery.trim()}"` : 'Nenhum produto'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5">
                      {visibleProducts.map((p) => {
                        const qty = qtyByProduct.get(p.id) ?? 0
                        const soldOut = p.stockQuantity === 0
                        return (
                          <button
                            key={p.id}
                            onClick={() => addProduct(p)}
                            disabled={!ticketOpen || soldOut || busyKey === `p:${p.id}`}
                            className="relative text-left rounded-[10px] border border-border bg-surface hover:bg-surface-hover transition-colors p-3 flex flex-col gap-1 min-h-[84px] disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {qty > 0 && (
                              <span className="absolute -top-2 -right-2 min-w-6 h-6 px-1.5 rounded-full bg-orange-500 text-white text-xs font-bold italic flex items-center justify-center">
                                {qty}
                              </span>
                            )}
                            <span className="text-sm font-semibold text-fg line-clamp-2">{p.name}</span>
                            <span className="mt-auto text-sm font-extrabold italic text-fg">{formatCurrency(p.price)}</span>
                            {soldOut && <span className="text-[11px] font-semibold italic text-tone-red-fg">Esgotado</span>}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* ── Coluna 3: ticket ── */}
              <section className="bg-surface border border-border rounded-xl shadow-card flex flex-col lg:max-h-[calc(100vh-190px)]">
                {!ticket ? (
                  <div className="flex flex-col items-center justify-center text-center py-16 px-6 text-fg-muted">
                    <Receipt size={40} className="mb-3 opacity-40" />
                    <p className="text-sm">Escolha uma comanda aberta para ver o ticket</p>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-border">
                      <div className="min-w-0">
                        <h2 className="text-base font-bold italic text-fg">Comanda #{ticket.number}</h2>
                        <p className="text-sm text-fg-muted truncate">{ticket.customerName}</p>
                      </div>
                      <button
                        onClick={() => openDetail(ticket.id)}
                        title="Detalhes / cancelar / excluir"
                        className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold italic text-link hover:underline"
                      >
                        Detalhes <ExternalLink size={12} />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto px-4 py-2 min-h-[120px]">
                      {ticket.items.length === 0 ? (
                        <p className="text-sm text-fg-muted text-center py-8">Nenhum item lançado</p>
                      ) : (
                        <ul className="divide-y divide-divider">
                          {ticket.items.map((it) => (
                            <li key={it.id} className="py-2.5 flex items-center gap-2">
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-fg truncate">{it.product.name}</p>
                                <p className="text-xs text-fg-muted">{formatCurrency(Number(it.unitPrice))} un.</p>
                              </div>
                              {ticketOpen && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={() => decrementItem(it.id, it.productId, it.quantity)}
                                    disabled={busyKey === `i:${it.id}`}
                                    className="w-9 h-9 sm:w-7 sm:h-7 rounded-lg border border-border text-fg-muted hover:bg-surface-hover flex items-center justify-center transition-colors disabled:opacity-50"
                                    aria-label="Diminuir"
                                  >
                                    {it.quantity <= 1 ? <Trash2 size={13} /> : <Minus size={13} />}
                                  </button>
                                  <span className="w-6 text-center text-sm font-bold italic text-fg">{it.quantity}</span>
                                  <button
                                    onClick={() => addProduct(it.product)}
                                    disabled={busyKey === `p:${it.productId}` || busyKey === `i:${it.id}`}
                                    className="w-9 h-9 sm:w-7 sm:h-7 rounded-lg border border-border text-fg-muted hover:bg-surface-hover flex items-center justify-center transition-colors disabled:opacity-50"
                                    aria-label="Aumentar"
                                  >
                                    <Plus size={13} />
                                  </button>
                                </div>
                              )}
                              <span className="w-20 text-right text-sm font-bold italic text-fg shrink-0">
                                {formatCurrency(Number(it.subtotal))}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="border-t border-border p-4 flex flex-col gap-3">
                      <div className="flex flex-col gap-1 text-xs text-fg-muted">
                        <div className="flex justify-between">
                          <span>Itens</span>
                          <span>{formatCurrency(ticketItemsTotal)}</span>
                        </div>
                        {ticketServiceAmount > 0 && (
                          <div className="flex justify-between">
                            <span>{ticket.serviceLabel ?? 'Serviço'}</span>
                            <span>{formatCurrency(ticketServiceAmount)}</span>
                          </div>
                        )}
                        {ticketAdjustment !== 0 && (
                          <div className={cn('flex justify-between items-center font-semibold', ticketAdjustment > 0 ? 'text-tone-amber-fg' : 'text-tone-green-fg')}>
                            <span>{ticketAdjustment > 0 ? 'Acréscimo' : 'Desconto'}</span>
                            <span className="flex items-center gap-1.5">
                              {ticketAdjustment > 0 ? '+' : '−'} {formatCurrency(Math.abs(ticketAdjustment))}
                              {ticketOpen && (
                                <button
                                  onClick={() => saveAdjustment(0)}
                                  disabled={adjusting}
                                  title="Remover ajuste"
                                  className="text-fg-muted hover:text-tone-red-fg disabled:opacity-50"
                                >
                                  <X size={12} />
                                </button>
                              )}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-end justify-between border-t border-divider pt-3">
                        <span className="text-sm text-fg-muted">Total</span>
                        <span className="text-[26px] leading-none font-extrabold italic tracking-[-.02em] text-fg">
                          {formatCurrency(ticketTotal)}
                        </span>
                      </div>

                      {(ticket.transactions?.length ?? 0) > 0 && (
                        <div className="flex flex-col gap-1 rounded-lg bg-surface-hover px-3 py-2">
                          <span className="text-[11px] font-semibold italic text-fg-muted uppercase tracking-wide">Recebido</span>
                          {ticket.transactions!.map((t) => (
                            <div key={t.id} className="flex items-center justify-between text-xs text-fg">
                              <span>{METHOD_LABELS[t.paymentMethod] ?? t.paymentMethod} · {new Date(t.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                              <span className="flex items-center gap-1.5 font-semibold">
                                {formatCurrency(Number(t.amount))}
                                {ticketOpen && (
                                  <button
                                    onClick={() => undoPayment(t.id)}
                                    disabled={busyKey === `t:${t.id}`}
                                    title="Desfazer recebimento"
                                    className="text-fg-muted hover:text-tone-red-fg disabled:opacity-50"
                                  >
                                    <X size={12} />
                                  </button>
                                )}
                              </span>
                            </div>
                          ))}
                          <div className="flex justify-between text-xs font-semibold italic text-tone-amber-fg border-t border-border pt-1 mt-0.5">
                            <span>Restante</span>
                            <span>{formatCurrency(ticketRemaining)}</span>
                          </div>
                        </div>
                      )}

                      {ticketOpen && (
                        <>
                          {adjustOpen ? (
                            <AdjustmentEditor
                              base={ticketTotal - ticketAdjustment}
                              paid={ticketPaid}
                              current={ticketAdjustment}
                              busy={adjusting}
                              onApply={saveAdjustment}
                              onCancel={() => setAdjustOpen(false)}
                            />
                          ) : (
                            <button
                              onClick={() => setAdjustOpen(true)}
                              className="self-start text-xs font-semibold italic text-link hover:underline"
                            >
                              {ticketAdjustment !== 0 ? 'Alterar acréscimo/desconto' : '+ Acréscimo ou desconto'}
                            </button>
                          )}

                          <div className="grid grid-cols-3 gap-1.5">
                            {PAYMENT_METHODS.map((m) => (
                              <button
                                key={m}
                                onClick={() => setPayMethod(m)}
                                className={cn(
                                  'h-9 rounded-lg text-xs font-semibold italic transition-colors',
                                  payMethod === m ? 'bg-fg text-background' : 'bg-surface-hover text-fg-muted hover:text-fg',
                                )}
                              >
                                {METHOD_LABELS[m] ?? m}
                              </button>
                            ))}
                          </div>
                          <div>
                            <label className="text-xs font-medium text-fg-muted block mb-1">Valor recebido agora</label>
                            <input
                              type="number" min={0} step={0.01}
                              placeholder={formatCurrency(ticketRemaining)}
                              value={receiveAmount}
                              onChange={(e) => setReceiveAmount(e.target.value)}
                              className="w-full h-10 rounded-lg border border-border px-3 text-sm bg-surface text-fg outline-none focus:border-orange-500"
                            />
                            <p className="text-[11px] text-fg-muted mt-1">Deixe vazio para receber o restante. Valor menor deixa a comanda aberta com o saldo.</p>
                          </div>
                          <Button size="lg" onClick={receive} loading={paying} disabled={ticketRemaining <= 0}>
                            <CheckCircle size={16} />
                            {receiveIsFull
                              ? `Receber e fechar ${formatCurrency(ticketRemaining)}`
                              : `Receber parcial ${formatCurrency(receiveValue || 0)}`}
                          </Button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>

            {/* ── Histórico (CLOSED) ── */}
            <div>
              <button
                onClick={() => setShowHistory((v) => !v)}
                className="flex items-center gap-2 mb-3 text-fg"
              >
                <History size={16} className="text-fg-muted" />
                <h2 className="text-base font-bold italic">Histórico de pagamentos</h2>
                {filteredClosed.length > 0 && <Badge label={String(filteredClosed.length)} variant="gray" />}
                <span className="text-xs italic font-semibold text-fg-muted">{showHistory ? 'ocultar' : 'mostrar'}</span>
              </button>

              {showHistory && (
                filteredClosed.length === 0 ? (
                  <p className="text-sm text-fg-muted text-center py-6">Nenhuma comanda paga ainda</p>
                ) : (
                  <div className="bg-surface rounded-xl border border-border shadow-card divide-y divide-divider overflow-hidden">
                    {filteredClosed.map((order) => (
                      <button
                        key={order.id}
                        onClick={() => openDetail(order.id)}
                        className="w-full flex items-center gap-4 px-4 py-3 hover:bg-surface-hover transition-colors text-left"
                      >
                        <div className="w-10 h-10 rounded-full bg-surface-hover flex items-center justify-center shrink-0">
                          <p className="text-xs font-bold italic text-fg-muted">#{order.number}</p>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-fg truncate">{order.customerName}</p>
                          <p className="text-xs text-fg-muted">
                            {order.items.length} {order.items.length === 1 ? 'item' : 'itens'}
                            {order.paymentMethod && ` · ${METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod}`}
                            {' · '}{formatDate(order.createdAt)}
                            {Number(order.adjustment ?? 0) !== 0 && ` · ${Number(order.adjustment) > 0 ? 'acréscimo' : 'desconto'} ${formatCurrency(Math.abs(Number(order.adjustment)))}`}
                          </p>
                        </div>
                        <p className="text-sm font-bold italic text-fg shrink-0">{formatCurrency(Number(order.total))}</p>
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>
          </>
        )}
      </div>

      <OrdersReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onOpenOrder={(id) => { setReportOpen(false); openDetail(id) }}
      />

      <OrderForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={(order) => {
          setFormOpen(false)
          load()
          setSelectedOrderId(order.id)
        }}
      />

      {selectedOrderId && (
        <OrderDetail
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
          orderId={selectedOrderId}
          onRefresh={() => {
            load()
            if (selectedOrderId) barApi.getOrder(selectedOrderId).then(setTicket).catch(() => setSelectedOrderId(null))
          }}
        />
      )}

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={handleClearAll}
        title="Remover todas as comandas"
        message={
          partialOrdersCount > 0
            ? `Isso vai cancelar ${ordersToClear.length} comanda(s) em aberto. Esta ação não pode ser desfeita. ${partialOrdersCount} comanda(s) com pagamento parcial já registrado serão mantidas e não serão canceladas.`
            : `Isso vai cancelar as ${ordersToClear.length} comanda(s) em aberto. Esta ação não pode ser desfeita.`
        }
        confirmLabel={clearing ? 'Removendo...' : 'Remover todas'}
      />
    </Layout>
  )
}
