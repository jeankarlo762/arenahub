import { useState, useEffect, useCallback, useMemo, FormEvent } from 'react'
import toast from 'react-hot-toast'
import { Plus, Pencil, Trash2, Receipt } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { EmptyState } from '../../components/ui/EmptyState'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import * as financialApi from '../../api/financial.api'
import type { FixedExpense, FixedExpenseCategory, FixedExpenseInput } from '../../types/financial'
import { formatCurrency, formatBRLInput, parseBRLInput } from '../../utils/format'
import { errMsg } from '../../utils/apiError'

const CATEGORY_LABELS: Record<FixedExpenseCategory, string> = {
  RENT: 'Aluguel',
  UTILITIES: 'Água e energia',
  PAYROLL: 'Folha / funcionários',
  INTERNET: 'Internet e telefone',
  ACCOUNTING: 'Contabilidade',
  MAINTENANCE: 'Manutenção',
  TAXES: 'Impostos e taxas',
  MARKETING: 'Marketing',
  OTHER: 'Outras',
}

const CATEGORY_OPTIONS = (Object.keys(CATEGORY_LABELS) as FixedExpenseCategory[]).map((value) => ({
  value,
  label: CATEGORY_LABELS[value],
}))

interface FormState {
  name: string
  category: FixedExpenseCategory
  amount: string // máscara BRL (ex.: "1.500,00")
  dueDay: string
  active: boolean
  notes: string
}

const EMPTY_FORM: FormState = {
  name: '', category: 'RENT', amount: formatBRLInput(0), dueDay: '5', active: true, notes: '',
}

function toForm(e: FixedExpense): FormState {
  return {
    name: e.name,
    category: e.category,
    amount: formatBRLInput(e.amount),
    dueDay: String(e.dueDay),
    active: e.active,
    notes: e.notes ?? '',
  }
}

export default function FixedExpensesTab() {
  const [expenses, setExpenses] = useState<FixedExpense[]>([])
  const [loading, setLoading] = useState(true)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<FixedExpense | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({})
  const [saving, setSaving] = useState(false)

  const [deleting, setDeleting] = useState<FixedExpense | null>(null)
  const [deletingBusy, setDeletingBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setExpenses(await financialApi.listFixedExpenses())
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao carregar despesas fixas')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const { monthlyTotal, activeCount } = useMemo(() => {
    const active = expenses.filter((e) => e.active)
    return { monthlyTotal: active.reduce((sum, e) => sum + e.amount, 0), activeCount: active.length }
  }, [expenses])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setErrors({})
    setModalOpen(true)
  }

  function openEdit(e: FixedExpense) {
    setEditing(e)
    setForm(toForm(e))
    setErrors({})
    setModalOpen(true)
  }

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((er) => ({ ...er, [key]: undefined }))
  }

  function validate(): FixedExpenseInput | null {
    const next: Partial<Record<keyof FormState, string>> = {}
    const name = form.name.trim()
    const amount = parseBRLInput(form.amount)
    const dueDay = Number(form.dueDay)
    if (!name) next.name = 'Informe o nome da despesa'
    if (amount <= 0) next.amount = 'Informe um valor maior que zero'
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) next.dueDay = 'Dia de 1 a 31'
    setErrors(next)
    if (Object.keys(next).length > 0) return null
    return {
      name, category: form.category, amount, dueDay, active: form.active, notes: form.notes.trim() || null,
    }
  }

  async function handleSubmit(ev: FormEvent) {
    ev.preventDefault()
    const input = validate()
    if (!input) return
    setSaving(true)
    try {
      if (editing) {
        await financialApi.updateFixedExpense(editing.id, input)
        toast.success('Despesa atualizada')
      } else {
        await financialApi.createFixedExpense(input)
        toast.success('Despesa cadastrada')
      }
      setModalOpen(false)
      await load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar despesa')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    setDeletingBusy(true)
    try {
      await financialApi.deleteFixedExpense(deleting.id)
      toast.success('Despesa excluída')
      setDeleting(null)
      await load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir despesa')
    } finally {
      setDeletingBusy(false)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Total mensal (ativas)</p>
          <p className="text-xl sm:text-2xl font-bold text-red-600 dark:text-red-400">{formatCurrency(monthlyTotal)}</p>
        </Card>
        <Card>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Projeção em 12 meses</p>
          <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">{formatCurrency(monthlyTotal * 12)}</p>
        </Card>
        <Card>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Despesas ativas</p>
          <p className="text-xl sm:text-2xl font-bold text-orange-700 dark:text-orange-400">
            {activeCount}
            <span className="text-sm font-normal text-gray-500 dark:text-gray-400"> de {expenses.length}</span>
          </p>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Despesas fixas</h2>
          <Button onClick={openCreate}><Plus size={16} /> Nova despesa</Button>
        </div>

        {expenses.length === 0 ? (
          <EmptyState
            icon={<Receipt size={32} />}
            title="Nenhuma despesa fixa cadastrada"
            description="Cadastre aluguel, energia, folha e outros custos que se repetem todo mês."
            action={{ label: 'Nova despesa', onClick: openCreate }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                  <th className="py-2 pr-4 font-medium">Despesa</th>
                  <th className="py-2 pr-4 font-medium">Categoria</th>
                  <th className="py-2 pr-4 font-medium">Vencimento</th>
                  <th className="py-2 pr-4 font-medium text-right">Valor mensal</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id} className={`border-b border-gray-100 dark:border-gray-800 last:border-0 ${e.active ? '' : 'opacity-60'}`}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-gray-900 dark:text-gray-100">{e.name}</p>
                      {e.notes && <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xs truncate" title={e.notes}>{e.notes}</p>}
                    </td>
                    <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">{CATEGORY_LABELS[e.category] ?? e.category}</td>
                    <td className="py-3 pr-4 text-gray-600 dark:text-gray-300 whitespace-nowrap">Todo dia {e.dueDay}</td>
                    <td className="py-3 pr-4 text-right font-semibold text-gray-900 dark:text-gray-100 whitespace-nowrap">{formatCurrency(e.amount)}</td>
                    <td className="py-3 pr-4"><Badge label={e.active ? 'Ativa' : 'Pausada'} status={e.active ? 'active' : 'inactive'} /></td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => openEdit(e)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-orange-600 hover:bg-gray-100 dark:hover:bg-gray-700"
                        aria-label={`Editar ${e.name}`}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        onClick={() => setDeleting(e)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-gray-100 dark:hover:bg-gray-700"
                        aria-label={`Excluir ${e.name}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editing ? 'Editar despesa fixa' : 'Nova despesa fixa'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" form="fixed-expense-form" loading={saving}>{editing ? 'Salvar' : 'Cadastrar'}</Button>
          </>
        }
      >
        <form id="fixed-expense-form" onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <Input
            label="Nome"
            value={form.name}
            maxLength={100}
            placeholder="Ex.: Aluguel do galpão"
            onChange={(e) => set('name', e.target.value)}
            error={errors.name}
            autoFocus
          />
          <Select
            label="Categoria"
            value={form.category}
            options={CATEGORY_OPTIONS}
            onChange={(e) => set('category', e.target.value as FixedExpenseCategory)}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Valor mensal (R$)"
              inputMode="numeric"
              value={form.amount}
              onChange={(e) => set('amount', formatBRLInput(parseBRLInput(e.target.value)))}
              error={errors.amount}
            />
            <Input
              label="Dia do vencimento"
              type="number"
              min={1}
              max={31}
              value={form.dueDay}
              onChange={(e) => set('dueDay', e.target.value)}
              error={errors.dueDay}
            />
          </div>
          <p className="-mt-2 text-xs text-gray-500 dark:text-gray-400">
            Em meses mais curtos, o dia 29, 30 ou 31 vale o último dia do mês.
          </p>
          <div className="flex flex-col gap-1">
            <label htmlFor="fixed-expense-notes" className="text-sm font-medium text-gray-700 dark:text-gray-300">Observações</label>
            <textarea
              id="fixed-expense-notes"
              rows={2}
              maxLength={500}
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-400"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => set('active', e.target.checked)}
              className="rounded border-gray-300 text-orange-500 focus:ring-orange-400"
            />
            Despesa ativa (entra no total mensal)
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => !deletingBusy && setDeleting(null)}
        onConfirm={handleDelete}
        loading={deletingBusy}
        title="Excluir despesa"
        message={`Excluir "${deleting?.name ?? ''}"? Para só parar de contar, pause a despesa em vez de excluir.`}
        confirmLabel="Excluir"
      />
    </div>
  )
}
