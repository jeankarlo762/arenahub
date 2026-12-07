import { useCallback, useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, Megaphone, CalendarDays, Repeat, Clock } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { PromotionForm } from './PromotionForm'
import { Toggle } from './Toggle'
import * as marketingApi from '../../api/marketing.api'
import {
  PROMOTION_SCOPE_LABELS,
  PROMOTION_TYPE_LABELS,
  WEEKDAY_LABELS,
  parseWeekdays,
  type Promotion,
} from '../../types/marketing'
import { formatCurrency } from '../../utils/format'
import { formatDate } from '../../utils/date'
import { errMsg } from '../../utils/apiError'

/** Resumo em uma linha do que a promoção entrega. */
function benefitLabel(p: Promotion): string {
  if (p.type === 'DISCOUNT') return `${Number(p.discountPercent ?? 0)}% de desconto`
  if (p.type === 'BUNDLE') return `Combo por ${formatCurrency(Number(p.bundlePrice ?? 0))}`
  return `Compre ${p.buyQuantity} leve ${p.getQuantity}`
}

/** Resumo da vigência: dias fixos da semana ou período. */
function scheduleLabel(p: Promotion): string {
  const window = p.startTime && p.endTime ? ` · ${p.startTime} às ${p.endTime}` : ''
  if (p.recurring) {
    const days = parseWeekdays(p.weekdays)
    const names = days.length === 7 ? 'Todos os dias' : days.map((d) => WEEKDAY_LABELS[d]).join(', ')
    return `${names || 'Todos os dias'}${window}`
  }
  const start = p.startDate ? formatDate(p.startDate) : '—'
  const end = p.endDate ? formatDate(p.endDate) : '—'
  return `${start} a ${end}${window}`
}

export function PromotionsTab() {
  const [promotions, setPromotions] = useState<Promotion[]>([])
  const [activeToday, setActiveToday] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Promotion | undefined>()
  const [deleteTarget, setDeleteTarget] = useState<Promotion | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [all, active] = await Promise.all([
        marketingApi.listPromotions(),
        marketingApi.listActivePromotions().catch(() => [] as Promotion[]),
      ])
      setPromotions(all)
      setActiveToday(new Set(active.map((p) => p.id)))
    } catch {
      toast.error('Erro ao carregar promoções')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function toggleActive(promotion: Promotion) {
    try {
      await marketingApi.togglePromotion(promotion.id, !promotion.active)
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao alterar a promoção')
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await marketingApi.deletePromotion(deleteTarget.id)
      toast.success('Promoção excluída')
      setDeleteTarget(null)
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir promoção')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm text-fg-muted">
          Promoções de dia fixo (toda sexta, por exemplo) ou por período, valendo em itens do bar, quadras ou horários.
        </p>
        <Button size="sm" onClick={() => { setEditTarget(undefined); setFormOpen(true) }}>
          <Plus size={14} /> Nova promoção
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Spinner size="lg" className="text-primary-500" /></div>
      ) : promotions.length === 0 ? (
        <EmptyState
          icon={<Megaphone size={44} />}
          title="Nenhuma promoção cadastrada"
          description="Crie uma promoção recorrente ou com data de início e fim."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {promotions.map((p) => (
            <div
              key={p.id}
              className={`rounded-xl border p-4 flex flex-col gap-3 bg-surface shadow-card ${
                p.active ? 'border-border' : 'border-border opacity-70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold italic text-fg truncate">{p.name}</h3>
                    {activeToday.has(p.id) && p.active && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-tone-green-bg text-tone-green-fg">
                        Vale hoje
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-link font-medium">{benefitLabel(p)}</p>
                </div>
                <Badge label={p.active ? 'Ativa' : 'Inativa'} status={p.active ? 'active' : 'inactive'} />
              </div>

              <div className="flex flex-col gap-1 text-xs text-fg-muted">
                <span className="flex items-center gap-1.5">
                  {p.recurring ? <Repeat size={12} /> : <CalendarDays size={12} />}
                  {scheduleLabel(p)}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock size={12} />
                  {PROMOTION_TYPE_LABELS[p.type]} · {PROMOTION_SCOPE_LABELS[p.scope]}
                </span>
              </div>

              {p.items.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {p.items.map((item, i) => (
                    <span
                      key={item.id ?? i}
                      className="text-[11px] px-2 py-0.5 rounded-full bg-surface-hover text-fg-muted"
                    >
                      {item.barProduct?.name ?? item.court?.name ?? 'Item'}
                      {p.type === 'BUNDLE' && item.quantity > 1 ? ` ×${item.quantity}` : ''}
                      {p.type === 'BUY_X_GET_Y' && item.role === 'GET' ? ' (grátis)' : ''}
                    </span>
                  ))}
                </div>
              )}

              {p.description && <p className="text-xs text-fg-muted">{p.description}</p>}

              <div className="flex items-center gap-1 justify-end border-t border-border pt-2">
                <Button variant="ghost" size="sm" onClick={() => { setEditTarget(p); setFormOpen(true) }}>
                  <Pencil size={14} /> Editar
                </Button>
                <Toggle checked={p.active} onChange={() => toggleActive(p)} label={p.active ? 'Desativar promoção' : 'Ativar promoção'} />
                <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(p)}>
                  <Trash2 size={14} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <PromotionForm
        open={formOpen}
        promotion={editTarget}
        onClose={() => setFormOpen(false)}
        onSuccess={load}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Excluir promoção"
        message={`Excluir a promoção "${deleteTarget?.name}"? Ela deixa de valer imediatamente.`}
        confirmLabel="Excluir"
        loading={deleting}
      />
    </div>
  )
}
