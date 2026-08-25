import { useCallback, useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, Ticket, Copy } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Table } from '../../components/ui/Table'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { CouponForm } from './CouponForm'
import * as marketingApi from '../../api/marketing.api'
import type { Coupon } from '../../types/marketing'
import { formatCurrency } from '../../utils/format'
import { formatDate } from '../../utils/date'
import { errMsg } from '../../utils/apiError'

const STATUS_LABEL: Record<Coupon['status'], { label: string; status: string }> = {
  ACTIVE: { label: 'Ativo', status: 'active' },
  INACTIVE: { label: 'Inativo', status: 'inactive' },
  EXPIRED: { label: 'Expirado', status: 'inactive' },
  EXHAUSTED: { label: 'Esgotado', status: 'inactive' },
}

export function CouponsTab() {
  const [coupons, setCoupons] = useState<Coupon[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Coupon | undefined>()
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setCoupons(await marketingApi.listCoupons())
    } catch {
      toast.error('Erro ao carregar cupons')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await marketingApi.deleteCoupon(deleteTarget.id)
      toast.success(`Cupom ${deleteTarget.code} excluído`)
      setDeleteTarget(null)
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir cupom')
    } finally {
      setDeleting(false)
    }
  }

  async function toggleActive(coupon: Coupon) {
    try {
      await marketingApi.updateCoupon(coupon.id, { active: !coupon.active })
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao alterar o cupom')
    }
  }

  function copyCode(code: string) {
    navigator.clipboard?.writeText(code)
      .then(() => toast.success(`${code} copiado`))
      .catch(() => toast.error('Não foi possível copiar'))
  }

  const columns = [
    {
      key: 'code',
      header: 'Cupom',
      cell: (c: Coupon) => (
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold tracking-wide text-gray-900 dark:text-gray-100">{c.code}</span>
          <button
            type="button"
            onClick={() => copyCode(c.code)}
            title="Copiar código"
            className="text-gray-400 hover:text-orange-500 transition-colors"
          >
            <Copy size={13} />
          </button>
        </div>
      ),
    },
    {
      key: 'discount',
      header: 'Desconto',
      cell: (c: Coupon) => (
        <div className="flex flex-col">
          <span className="font-semibold text-green-600 dark:text-green-400">{Number(c.discountPercent)}%</span>
          {c.maxDiscount != null && (
            <span className="text-[11px] text-gray-400">até {formatCurrency(Number(c.maxDiscount))}</span>
          )}
        </div>
      ),
    },
    {
      key: 'rules',
      header: 'Regras',
      cell: (c: Coupon) => (
        <div className="flex flex-col text-xs text-gray-500 dark:text-gray-400">
          <span>{c.minAmount != null ? `Mínimo ${formatCurrency(Number(c.minAmount))}` : 'Sem valor mínimo'}</span>
          <span>{c.maxUses != null ? `${c.usedCount}/${c.maxUses} usos` : `${c.usedCount} usos (ilimitado)`}</span>
        </div>
      ),
    },
    {
      key: 'expires',
      header: 'Expira em',
      cell: (c: Coupon) => (
        <span className={`text-sm ${c.expired ? 'text-red-500' : 'text-gray-600 dark:text-gray-300'}`}>
          {c.expiresAt ? formatDate(c.expiresAt) : 'Sem expiração'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (c: Coupon) => <Badge label={STATUS_LABEL[c.status].label} status={STATUS_LABEL[c.status].status} />,
    },
    {
      key: 'actions',
      header: '',
      cell: (c: Coupon) => (
        <div className="flex items-center gap-1 justify-end">
          <Button variant="ghost" size="sm" onClick={() => { setEditTarget(c); setFormOpen(true) }}>
            <Pencil size={14} /> Editar
          </Button>
          <Button variant="ghost" size="sm" onClick={() => toggleActive(c)}>
            {c.active ? 'Desativar' : 'Ativar'}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(c)}>
            <Trash2 size={14} />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          O cliente digita o cupom no link público de agendamento e o desconto entra no total.
        </p>
        <Button size="sm" onClick={() => { setEditTarget(undefined); setFormOpen(true) }}>
          <Plus size={14} /> Novo cupom
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Spinner size="lg" className="text-orange-500" /></div>
      ) : coupons.length === 0 ? (
        <EmptyState
          icon={<Ticket size={44} />}
          title="Nenhum cupom cadastrado"
          description="Crie um cupom com percentual de desconto e prazo de validade."
        />
      ) : (
        <Table columns={columns} data={coupons} keyExtractor={(c) => c.id} />
      )}

      <CouponForm
        open={formOpen}
        coupon={editTarget}
        onClose={() => setFormOpen(false)}
        onSuccess={load}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Excluir cupom"
        message={`Excluir o cupom "${deleteTarget?.code}"? Quem já usou mantém o desconto, mas ele deixa de valer imediatamente.`}
        confirmLabel="Excluir"
        loading={deleting}
      />
    </div>
  )
}
