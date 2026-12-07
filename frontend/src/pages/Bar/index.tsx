import { useState, useEffect, useCallback, useRef } from 'react'
import toast from 'react-hot-toast'
import { Pencil, Trash2, Package, Download, Medal, Plus, X, Boxes, AlertTriangle } from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { Layout } from '../../components/layout/Layout'
import { PageHead } from '../../components/layout/PageHead'
import { StatCard, StatRow } from '../../components/ui/StatCard'
import { Badge } from '../../components/ui/Badge'
import { Table } from '../../components/ui/Table'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Card } from '../../components/ui/Card'
import { Modal } from '../../components/ui/Modal'
import { DatePicker } from '../../components/ui/DatePicker'
import { ProductForm } from './ProductForm'
import type { BarProduct } from '../../types/bar'
import type { BarStats, BarCategory } from '../../api/bar.api'
import * as barApi from '../../api/bar.api'
import { formatCurrency, formatCurrencyAxis } from '../../utils/format'
import { formatDate } from '../../utils/date'
import { errMsg } from '../../utils/apiError'
import { downloadCsv } from '../../utils/csv'

type Tab = 'products' | 'stock' | 'stats'

/** A partir de quantas unidades o produto entra em "Estoque baixo". */
const LOW_STOCK = 5
type StatsPeriod = 'today' | 'week' | 'month' | 'custom'

function getPeriodDates(period: StatsPeriod): { start: string; end: string } {
  const today = new Date().toISOString().slice(0, 10)
  if (period === 'today') return { start: today, end: today }
  if (period === 'week') {
    const d = new Date()
    d.setDate(d.getDate() - 6)
    return { start: d.toISOString().slice(0, 10), end: today }
  }
  return { start: `${today.slice(0, 7)}-01`, end: today }
}

function exportCSV(stats: BarStats, startDate: string, endDate: string) {
  const rows: (string | number)[][] = [
    ['Data', 'Faturamento', 'Comandas'],
    ...stats.daily.map((d) => [d.date, formatCurrency(d.revenue), String(d.count)]),
    [],
    ['Período', `${startDate} - ${endDate}`],
    ['Faturamento Total', formatCurrency(stats.revenue)],
    ['Comandas pagas', String(stats.orderCount)],
    ['Itens vendidos', String(stats.itemCount)],
    ['Ticket médio', formatCurrency(stats.avgTicket)],
    [],
    ['Ranking de produtos'],
    ['#', 'Produto', 'Quantidade', 'Receita'],
    ...stats.topProducts.map((p, i) => [String(i + 1), p.name, String(p.quantity), formatCurrency(p.revenue)]),
  ]
  downloadCsv(rows, `relatorio-bar-${startDate}-${endDate}.csv`)
}

export default function BarPage() {
  const today = new Date().toISOString().slice(0, 10)
  const [tab, setTab] = useState<Tab>('products')

  // Categories state
  const [categories, setCategories] = useState<BarCategory[]>([])
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [addingCategory, setAddingCategory] = useState(false)
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null)
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null)

  // Products state
  const [products, setProducts] = useState<BarProduct[]>([])
  const [productsLoading, setProductsLoading] = useState(true)
  const [productFormOpen, setProductFormOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<BarProduct | undefined>()
  const [deleteProductId, setDeleteProductId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Stock state
  const [stockValues, setStockValues] = useState<Record<string, string>>({})
  const [savingStockId, setSavingStockId] = useState<string | null>(null)

  // Stats state
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriod>('week')
  const [statsStartDate, setStatsStartDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 6)
    return d.toISOString().slice(0, 10)
  })
  const [statsEndDate, setStatsEndDate] = useState(today)
  const [stats, setStats] = useState<BarStats | null>(null)
  const [statsLoading, setStatsLoading] = useState(false)
  // Indicadores do topo (visual Pulso): vendas de hoje, independentes do período do relatório.
  const [todayStats, setTodayStats] = useState<BarStats | null>(null)

  const loadCategories = useCallback(async () => {
    try { setCategories(await barApi.listCategories()) } catch { /* ignore */ }
  }, [])

  const loadProducts = useCallback(async () => {
    setProductsLoading(true)
    try { setProducts(await barApi.listProducts()) }
    finally { setProductsLoading(false) }
  }, [])

  const statsRequestIdRef = useRef(0)
  const loadStats = useCallback(async () => {
    const requestId = ++statsRequestIdRef.current
    setStatsLoading(true)
    try {
      const s = await barApi.getBarStats(statsStartDate, statsEndDate)
      if (requestId !== statsRequestIdRef.current) return
      setStats(s)
    } catch (err) {
      if (requestId !== statsRequestIdRef.current) return
      toast.error(errMsg(err) ?? 'Erro ao carregar relatório')
    } finally {
      if (requestId === statsRequestIdRef.current) setStatsLoading(false)
    }
  }, [statsStartDate, statsEndDate])

  useEffect(() => { loadCategories() }, [loadCategories])
  useEffect(() => { loadProducts() }, [loadProducts])
  useEffect(() => { barApi.getBarStats(today, today).then(setTodayStats).catch(() => {}) }, [today])
  useEffect(() => { if (tab === 'stats') loadStats() }, [tab, loadStats])

  // Preenche o valor editável de estoque só na primeira vez que cada produto
  // aparece — não sobrescreve o que o usuário já está digitando.
  useEffect(() => {
    setStockValues((prev) => {
      const next = { ...prev }
      let changed = false
      for (const p of products) {
        if (!(p.id in next)) {
          next[p.id] = p.stockQuantity != null ? String(p.stockQuantity) : ''
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [products])

  function applyPeriod(p: StatsPeriod) {
    setStatsPeriod(p)
    if (p !== 'custom') {
      const { start, end } = getPeriodDates(p)
      setStatsStartDate(start)
      setStatsEndDate(end)
    }
  }

  async function handleAddCategory() {
    if (!newCategoryName.trim()) return
    setAddingCategory(true)
    try {
      await barApi.createCategory(newCategoryName.trim())
      setNewCategoryName('')
      toast.success('Categoria criada')
      loadCategories()
      loadProducts()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao criar categoria')
    } finally {
      setAddingCategory(false)
    }
  }

  async function handleDeleteCategory() {
    if (!confirmDeleteCategoryId) return
    setDeletingCategoryId(confirmDeleteCategoryId)
    try {
      await barApi.deleteCategory(confirmDeleteCategoryId)
      toast.success('Categoria removida')
      setConfirmDeleteCategoryId(null)
      loadCategories()
      loadProducts()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover categoria')
    } finally {
      setDeletingCategoryId(null)
    }
  }

  async function handleDeleteProduct() {
    if (!deleteProductId) return
    setDeleting(true)
    try {
      await barApi.deleteProduct(deleteProductId)
      toast.success('Produto removido')
      setDeleteProductId(null)
      loadProducts()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover produto')
    } finally {
      setDeleting(false)
    }
  }

  async function handleSaveStock(id: string) {
    const raw = (stockValues[id] ?? '').trim()
    if (raw && (!/^\d+$/.test(raw) || Number(raw) < 0)) {
      toast.error('Quantidade inválida')
      return
    }
    const stockQuantity = raw ? Number(raw) : null
    setSavingStockId(id)
    try {
      await barApi.updateProduct(id, { stockQuantity })
      setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, stockQuantity } : p)))
      toast.success('Estoque atualizado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar estoque')
    } finally {
      setSavingStockId(null)
    }
  }

  const productsByCategory = products.reduce<Record<string, BarProduct[]>>((acc, p) => {
    const cat = p.category || 'Sem categoria'
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(p)
    return acc
  }, {})

  const sortedCategories = Object.entries(productsByCategory).sort(([a], [b]) => {
    if (a === 'Sem categoria') return 1
    if (b === 'Sem categoria') return -1
    return a.localeCompare(b, 'pt-BR')
  })

  // Reposição: produtos com controle de estoque no limite ou zerados.
  const lowStock = products.filter((p) => p.active && p.stockQuantity != null && p.stockQuantity <= LOW_STOCK)
  const outOfStock = lowStock.filter((p) => p.stockQuantity === 0).length

  const periodLabels: Record<StatsPeriod, string> = { today: 'Hoje', week: 'Semana', month: 'Mês', custom: 'Personalizado' }

  return (
    <Layout title="Bar" hideTitle>
      <div className="flex flex-col gap-4">
        <PageHead title="Bar" subtitle="Produtos, estoque e vendas">
          {tab === 'products' && (
            <>
              <Button variant="ghost" onClick={() => setCategoriesModalOpen(true)}>Categorias</Button>
              <Button variant="secondary" onClick={() => setTab('stock')}>Entrada de estoque</Button>
              <Button onClick={() => { setEditingProduct(undefined); setProductFormOpen(true) }}>Novo produto</Button>
            </>
          )}
          {tab === 'stats' && stats && (
            <Button variant="secondary" onClick={() => exportCSV(stats, statsStartDate, statsEndDate)}>
              <Download size={15} /> Exportar CSV
            </Button>
          )}
        </PageHead>

        <StatRow>
          <StatCard
            accent
            loading={!todayStats}
            label="Vendas hoje"
            value={formatCurrency(todayStats?.revenue ?? 0)}
            hint={`${todayStats?.orderCount ?? 0} ${todayStats?.orderCount === 1 ? 'comanda paga' : 'comandas pagas'}`}
          />
          <StatCard loading={!todayStats} label="Ticket médio" value={formatCurrency(todayStats?.avgTicket ?? 0)} hint={`${todayStats?.itemCount ?? 0} itens vendidos`} />
          <StatCard
            loading={!todayStats}
            label="Mais vendido"
            value={todayStats?.topProducts[0]?.name ?? '—'}
            hint={todayStats?.topProducts[0] ? `${todayStats.topProducts[0].quantity} unidades` : 'Sem vendas hoje'}
          />
          <StatCard
            loading={productsLoading}
            label="Reposição"
            value={`${lowStock.length} ${lowStock.length === 1 ? 'produto' : 'produtos'}`}
            hint={outOfStock > 0 ? `${outOfStock} sem estoque` : 'Estoque em dia'}
            hintTone={outOfStock > 0 ? 'down' : undefined}
          />
        </StatRow>

        {/* Abas */}
        <div className="max-w-full max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
          <div className="inline-flex gap-0.5 p-1 rounded-full border border-border bg-surface w-max">
            {([['products', 'Produtos'], ['stock', 'Estoque'], ['stats', 'Relatório']] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`px-4 h-8 text-[13px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${tab === key ? 'bg-surface-hover text-fg font-semibold' : 'text-fg-muted hover:text-fg'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* ── PRODUTOS (tabela) ── */}
        {tab === 'products' && (
          productsLoading ? (
            <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
          ) : products.length === 0 ? (
            <div className="text-center py-16 text-fg-muted">
              <Package size={48} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm">Nenhum produto cadastrado</p>
            </div>
          ) : (
            <Table
              data={sortedCategories.flatMap(([category, items]) => items.map((product) => ({ category, product })))}
              keyExtractor={(row) => row.product.id}
              columns={[
                {
                  key: 'name',
                  header: 'Produto',
                  cell: ({ product }) => (
                    <div className="flex items-center gap-3 min-w-0">
                      {product.photo && (
                        <img src={barApi.productPhotoUrl(product.photo.id)} alt="" className="w-9 h-9 rounded-[10px] object-cover shrink-0 border border-border" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-fg truncate">{product.name}</p>
                        {product.description && <p className="text-xs text-fg-muted truncate max-w-[280px]">{product.description}</p>}
                      </div>
                    </div>
                  ),
                },
                { key: 'category', header: 'Categoria', cell: ({ category }) => category },
                { key: 'price', header: 'Preço', className: 'text-right tabular-nums', cell: ({ product }) => formatCurrency(product.price) },
                { key: 'stock', header: 'Estoque', className: 'text-right tabular-nums', cell: ({ product }) => (product.stockQuantity != null ? product.stockQuantity : '—') },
                {
                  key: 'status',
                  header: 'Situação',
                  cell: ({ product }) =>
                    !product.active ? <Badge label="Inativo" variant="gray" />
                      : product.stockQuantity == null ? <Badge label="Sob pedido" variant="gray" />
                        : product.stockQuantity === 0 ? <Badge label="Sem estoque" variant="red" />
                          : product.stockQuantity <= LOW_STOCK ? <Badge label="Estoque baixo" variant="yellow" />
                            : <Badge label="Em estoque" variant="green" />,
                },
                {
                  key: 'actions',
                  header: '',
                  className: 'text-right',
                  cell: ({ product }) => (
                    <div className="flex gap-1 justify-end">
                      <button aria-label={`Editar ${product.name}`} onClick={() => { setEditingProduct(product); setProductFormOpen(true) }} className="p-1.5 text-fg-muted hover:text-link transition-colors">
                        <Pencil size={15} />
                      </button>
                      <button aria-label={`Excluir ${product.name}`} onClick={() => setDeleteProductId(product.id)} className="p-1.5 text-fg-muted hover:text-tone-red-fg transition-colors">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          )
        )}

        {/* ── ESTOQUE ── */}
        {tab === 'stock' && (
          productsLoading ? (
            <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
          ) : products.length === 0 ? (
            <div className="text-center py-16 text-fg-muted">
              <Boxes size={48} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm">Nenhum produto cadastrado</p>
            </div>
          ) : (
            <div className="bg-surface rounded-xl border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border bg-surface-hover">
                      {['Produto', 'Categoria', 'Estoque', ''].map((h) => (
                        <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-fg-muted uppercase tracking-wide">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...products].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((product) => {
                      const qty = product.stockQuantity
                      return (
                        <tr key={product.id} className="border-b border-border last:border-0 hover:bg-surface-hover transition-colors">
                          <td className="px-5 py-3 text-sm font-medium text-fg">{product.name}</td>
                          <td className="px-5 py-3 text-sm text-fg-muted">{product.category || 'Sem categoria'}</td>
                          <td className="px-5 py-3">
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={stockValues[product.id] ?? ''}
                              onChange={(e) => setStockValues((prev) => ({ ...prev, [product.id]: e.target.value }))}
                              onKeyDown={(e) => e.key === 'Enter' && handleSaveStock(product.id)}
                              placeholder="Não controlado"
                              className="w-32 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm text-fg focus:border-orange-500 focus:ring-1 focus:ring-orange-400 outline-none"
                            />
                            {qty === 0 && (
                              <span className="ml-2 inline-flex items-center gap-1 text-xs text-tone-red-fg font-medium">
                                <AlertTriangle size={11} /> Esgotado
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3">
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={savingStockId === product.id}
                              disabled={(stockValues[product.id] ?? '') === (qty != null ? String(qty) : '')}
                              onClick={() => handleSaveStock(product.id)}
                            >
                              Salvar
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )
        )}

        {/* ── RELATÓRIO ── */}
        {tab === 'stats' && (
          <div className="flex flex-col gap-6">
            {/* Period filter */}
            <div className="flex flex-col gap-3">
              <div className="flex gap-2 flex-wrap">
                {(['today', 'week', 'month', 'custom'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => applyPeriod(p)}
                    disabled={statsLoading}
                    className={`px-4 py-2 rounded-full text-sm font-semibold italic transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${statsPeriod === p ? 'bg-fg text-background' : 'bg-surface border border-border text-fg-muted hover:bg-surface-hover'}`}
                  >
                    {periodLabels[p]}
                  </button>
                ))}
              </div>
              <div className="flex items-end gap-3 flex-wrap">
                <DatePicker label="De" value={statsStartDate} onChange={(e) => { setStatsStartDate(e.target.value); setStatsPeriod('custom') }} disabled={statsLoading} className="w-36" />
                <DatePicker label="Até" value={statsEndDate} onChange={(e) => { setStatsEndDate(e.target.value); setStatsPeriod('custom') }} disabled={statsLoading} className="w-36" />
                <Button variant="secondary" onClick={loadStats} disabled={statsLoading}>Filtrar</Button>
              </div>
            </div>

            {statsLoading || !stats ? (
              <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
            ) : (
              <>
                {/* Summary cards */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                  <Card><p className="text-xs text-fg-muted mb-1">Faturamento</p><p className="text-lg min-[400px]:text-xl sm:text-2xl font-extrabold italic text-fg break-words">{formatCurrency(stats.revenue)}</p></Card>
                  <Card><p className="text-xs text-fg-muted mb-1">Comandas pagas</p><p className="text-xl sm:text-2xl font-extrabold italic tracking-[-.02em] text-fg">{stats.orderCount}</p></Card>
                  <Card><p className="text-xs text-fg-muted mb-1">Itens vendidos</p><p className="text-xl sm:text-2xl font-extrabold italic tracking-[-.02em] text-fg">{stats.itemCount}</p></Card>
                  <Card><p className="text-xs text-fg-muted mb-1">Ticket médio</p><p className="text-lg min-[400px]:text-xl sm:text-2xl font-extrabold italic tracking-[-.02em] text-tone-green-fg break-words">{formatCurrency(stats.avgTicket)}</p></Card>
                </div>

                {/* Bar chart */}
                <Card>
                  <h2 className="text-base font-semibold text-fg mb-4">Faturamento diário</h2>
                  {stats.daily.every((d) => d.revenue === 0) ? (
                    <p className="text-sm text-fg-muted text-center py-8">Nenhuma comanda paga neste período</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={stats.daily}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgb(var(--border))" />
                        <XAxis dataKey="date" tickFormatter={(d) => formatDate(d, 'dd/MM')} tick={{ fontSize: 11 }} />
                        <YAxis tickFormatter={(v: number) => formatCurrencyAxis(v)} tick={{ fontSize: 11 }} width={55} />
                        <Tooltip formatter={(v, _n, p) => [formatCurrency(Number(v)), `${p.payload?.count ?? 0} comanda(s)`]} labelFormatter={(l) => formatDate(l as string)} />
                        <Bar dataKey="revenue" fill="rgb(var(--primary))" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </Card>

                {/* Top products ranking */}
                {stats.topProducts.length > 0 && (
                  <Card>
                    <div className="flex items-center gap-2 mb-4">
                      <Medal size={18} className="text-orange-500" />
                      <h2 className="text-base font-semibold text-fg">Produtos mais vendidos</h2>
                    </div>
                    <div className="flex flex-col gap-2">
                      {stats.topProducts.map((p, i) => (
                        <div key={p.productId} className="flex items-center gap-3 p-3 rounded-lg bg-surface-hover">
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            i === 0 ? 'bg-tone-amber-bg text-tone-amber-fg' :
                            i === 1 ? 'bg-surface text-fg' :
                            i === 2 ? 'bg-primary-soft text-primary-soft-fg' :
                            'bg-surface text-fg-muted'
                          }`}>{i + 1}</span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-fg truncate">{p.name}</p>
                            <p className="text-xs text-fg-muted">{p.quantity} un. vendidas</p>
                          </div>
                          <p className="text-sm font-bold text-primary-soft-fg shrink-0">{formatCurrency(p.revenue)}</p>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <ProductForm open={productFormOpen} onClose={() => setProductFormOpen(false)} onSuccess={loadProducts} product={editingProduct} categories={categories} />

      {/* Categories modal */}
      <Modal
        open={categoriesModalOpen}
        onClose={() => setCategoriesModalOpen(false)}
        title="Gerenciar Categorias"
        size="sm"
      >
        <div className="flex flex-col gap-4">
          <div className="flex gap-2">
            <input
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddCategory()}
              placeholder="Nome da categoria..."
              className="flex-1 rounded-lg border border-border px-3 py-2 text-sm bg-surface text-fg focus:border-orange-500 focus:ring-1 focus:ring-orange-400 outline-none"
            />
            <Button onClick={handleAddCategory} loading={addingCategory} disabled={!newCategoryName.trim()}>
              <Plus size={15} />
            </Button>
          </div>
          {categories.length === 0 ? (
            <p className="text-sm text-fg-muted text-center py-4">Nenhuma categoria cadastrada</p>
          ) : (
            <div className="flex flex-col gap-1 max-h-64 overflow-y-auto">
              {categories.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between px-3 py-2 bg-surface-hover rounded-lg">
                  <span className="text-sm font-medium text-fg">{cat.name}</span>
                  <button
                    onClick={() => setConfirmDeleteCategoryId(cat.id)}
                    disabled={deletingCategoryId === cat.id}
                    className="p-1 text-fg-muted hover:text-tone-red-fg transition-colors disabled:opacity-50"
                  >
                    {deletingCategoryId === cat.id ? <Spinner size="sm" /> : <X size={14} />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteProductId}
        onClose={() => setDeleteProductId(null)}
        onConfirm={handleDeleteProduct}
        title="Remover produto"
        message="Deseja remover este produto do cardápio?"
        confirmLabel="Remover"
        loading={deleting}
      />

      <ConfirmDialog
        open={!!confirmDeleteCategoryId}
        onClose={() => setConfirmDeleteCategoryId(null)}
        onConfirm={handleDeleteCategory}
        title="Remover categoria"
        message="Deseja remover esta categoria? Os produtos vinculados a ela ficarão sem categoria."
        confirmLabel="Remover"
        loading={!!deletingCategoryId}
      />
    </Layout>
  )
}
