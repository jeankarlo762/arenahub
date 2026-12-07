import { useState, useEffect, useCallback, FormEvent } from 'react'
import toast from 'react-hot-toast'
import { Plus, Pencil, Trash2, ArrowDownCircle, ArrowUpCircle, Wallet } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DatePicker } from '../../components/ui/DatePicker'
import { EmptyState } from '../../components/ui/EmptyState'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import * as financialApi from '../../api/financial.api'
import type { ManualEntry, ManualEntryType, ManualEntriesResult } from '../../api/financial.api'
import { formatCurrency, formatBRLInput, parseBRLInput, PAYMENT_METHOD_LABELS } from '../../utils/format'
import { errMsg, getFieldErrors } from '../../utils/apiError'

// Lançamentos manuais: receitas adicionais e despesas avulsas que já
// aconteceram, sem categoria. As receitas também entram em Receitas › Tudo.

function today(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

function monthStart(): string {
  return `${today().slice(0, 8)}01`
}

function br(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

const METHOD_OPTIONS = [
  { value: '', label: 'Não informar' },
  { value: 'CASH', label: 'Dinheiro' },
  { value: 'PIX', label: 'PIX' },
  { value: 'CREDIT_CARD', label: 'Cartão de Crédito' },
  { value: 'DEBIT_CARD', label: 'Cartão de Débito' },
  { value: 'TRANSFER', label: 'Transferência' },
  { value: 'OTHER', label: 'Outra' },
]

const METHOD_LABEL = (m: string | null) => (m ? (PAYMENT_METHOD_LABELS[m] ?? (m === 'OTHER' ? 'Outra' : m)) : '—')

interface FormState {
  type: ManualEntryType
  description: string
  amount: string
  date: string
  method: string
}

const emptyForm = (type: ManualEntryType): FormState => ({ type, description: '', amount: formatBRLInput(0), date: today(), method: '' })

export default function ManualEntriesTab() {
  const [startDate, setStartDate] = useState(monthStart())
  const [endDate, setEndDate] = useState(today())
  const [typeFilter, setTypeFilter] = useState<'' | ManualEntryType>('')
  const [data, setData] = useState<ManualEntriesResult | null>(null)
  const [loading, setLoading] = useState(true)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ManualEntry | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm('INCOME'))
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<ManualEntry | null>(null)
  const [deletingBusy, setDeletingBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await financialApi.listManualEntries({ startDate, endDate, type: typeFilter || undefined }))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao carregar lançamentos')
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate, typeFilter])

  useEffect(() => { load() }, [load])

  function openCreate(type: ManualEntryType) {
    setEditing(null)
    setForm(emptyForm(type))
    setModalOpen(true)
  }

  function openEdit(e: ManualEntry) {
    setEditing(e)
    setForm({ type: e.type, description: e.description, amount: formatBRLInput(e.amount), date: e.date, method: e.method ?? '' })
    setModalOpen(true)
  }

  async function handleSubmit(ev: FormEvent) {
    ev.preventDefault()
    const amount = parseBRLInput(form.amount)
    if (!form.description.trim()) { toast.error('Descreva o lançamento'); return }
    if (amount <= 0) { toast.error('Informe um valor maior que zero'); return }
    if (!form.date) { toast.error('Informe a data'); return }
    if (form.date > today()) { toast.error('O lançamento deve ser de hoje ou de uma data passada'); return }
    const input = { type: form.type, description: form.description.trim(), amount, date: form.date, method: form.method || null }
    setSaving(true)
    try {
      if (editing) await financialApi.updateManualEntry(editing.id, input)
      else await financialApi.createManualEntry(input)
      toast.success(editing ? 'Lançamento atualizado' : 'Lançamento registrado')
      setModalOpen(false)
      await load()
    } catch (err) {
      const fe = getFieldErrors(err)
      toast.error((fe && Object.values(fe)[0]) ?? errMsg(err) ?? 'Erro ao salvar lançamento')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    setDeletingBusy(true)
    try {
      await financialApi.deleteManualEntry(deleting.id)
      toast.success('Lançamento excluído')
      setDeleting(null)
      await load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir lançamento')
    } finally {
      setDeletingBusy(false)
    }
  }

  const totals = data?.totals ?? { income: 0, expense: 0, balance: 0 }
  const items = data?.items ?? []

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40"><DatePicker label="De" value={startDate} max={endDate} onChange={(e) => setStartDate(e.target.value)} /></div>
        <div className="w-40"><DatePicker label="Até" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} /></div>
        <div className="w-44">
          <Select
            label="Tipo" value={typeFilter}
            options={[{ value: '', label: 'Todos' }, { value: 'INCOME', label: 'Receitas' }, { value: 'EXPENSE', label: 'Despesas' }]}
            onChange={(e) => setTypeFilter(e.target.value as '' | ManualEntryType)}
          />
        </div>
        <div className="flex gap-2 ml-auto">
          <Button variant="secondary" onClick={() => openCreate('EXPENSE')}><ArrowUpCircle size={16} /> Despesa</Button>
          <Button onClick={() => openCreate('INCOME')}><Plus size={16} /> Receita</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <p className="text-xs text-fg-muted mb-1">Receitas no período</p>
          <p className="text-xl sm:text-2xl font-extrabold italic tracking-tight text-tone-green-fg">{formatCurrency(totals.income)}</p>
        </Card>
        <Card>
          <p className="text-xs text-fg-muted mb-1">Despesas no período</p>
          <p className="text-xl sm:text-2xl font-extrabold italic tracking-tight text-tone-red-fg">{formatCurrency(totals.expense)}</p>
        </Card>
        <Card>
          <p className="text-xs text-fg-muted mb-1">Saldo dos lançamentos</p>
          <p className={`text-xl sm:text-2xl font-extrabold italic tracking-tight ${totals.balance >= 0 ? 'text-fg' : 'text-tone-red-fg'}`}>{formatCurrency(totals.balance)}</p>
        </Card>
      </div>

      <Card>
        <h2 className="text-base font-bold italic text-fg mb-1">Lançamentos</h2>
        <p className="text-xs text-fg-muted mb-4">Receitas adicionais e despesas avulsas já ocorridas. As receitas também aparecem em Receitas › Tudo.</p>
        {loading ? (
          <div className="flex justify-center py-10"><Spinner className="text-primary-500" /></div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Wallet size={32} />}
            title="Nenhum lançamento no período"
            description="Registre uma receita extra (ex.: aluguel de espaço, patrocínio) ou uma despesa avulsa (ex.: conserto)."
            action={{ label: 'Nova receita', onClick: () => openCreate('INCOME') }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] italic uppercase tracking-[.05em] text-fg-muted border-b border-border">
                  <th className="py-2 pr-4 font-semibold">Data</th>
                  <th className="py-2 pr-4 font-semibold">Descrição</th>
                  <th className="py-2 pr-4 font-semibold">Forma</th>
                  <th className="py-2 pr-4 font-semibold text-right">Valor</th>
                  <th className="py-2 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {items.map((e) => (
                  <tr key={e.id} className="border-b border-divider last:border-0">
                    <td className="py-3 pr-4 text-fg-muted whitespace-nowrap">{br(e.date)}</td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-1.5 text-fg font-medium">
                        {e.type === 'INCOME'
                          ? <ArrowDownCircle size={15} className="text-tone-green-fg shrink-0" />
                          : <ArrowUpCircle size={15} className="text-tone-red-fg shrink-0" />}
                        {e.description}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-fg-muted whitespace-nowrap">{METHOD_LABEL(e.method)}</td>
                    <td className={`py-3 pr-4 text-right font-semibold whitespace-nowrap ${e.type === 'INCOME' ? 'text-tone-green-fg' : 'text-tone-red-fg'}`}>
                      {e.type === 'INCOME' ? '+' : '−'} {formatCurrency(e.amount)}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button onClick={() => openEdit(e)} className="p-1.5 rounded-lg text-fg-muted hover:text-link hover:bg-surface-hover" aria-label={`Editar ${e.description}`}>
                        <Pencil size={16} />
                      </button>
                      <button onClick={() => setDeleting(e)} className="p-1.5 rounded-lg text-fg-muted hover:text-tone-red-fg hover:bg-surface-hover" aria-label={`Excluir ${e.description}`}>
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
        title={editing ? 'Editar lançamento' : form.type === 'INCOME' ? 'Nova receita' : 'Nova despesa'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" form="manual-entry-form" loading={saving}>{editing ? 'Salvar' : 'Registrar'}</Button>
          </>
        }
      >
        <form id="manual-entry-form" onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-2 gap-2">
            {(['INCOME', 'EXPENSE'] as const).map((t) => (
              <button
                key={t} type="button" onClick={() => setForm((f) => ({ ...f, type: t }))}
                className={`h-10 rounded-lg border text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  form.type === t
                    ? t === 'INCOME' ? 'border-tone-green-fg bg-tone-green-bg text-tone-green-fg' : 'border-tone-red-fg bg-tone-red-bg text-tone-red-fg'
                    : 'border-border text-fg-muted hover:bg-surface-hover'
                }`}
              >
                {t === 'INCOME' ? <ArrowDownCircle size={15} /> : <ArrowUpCircle size={15} />}
                {t === 'INCOME' ? 'Receita' : 'Despesa'}
              </button>
            ))}
          </div>
          <Input
            label="Descrição" value={form.description} maxLength={150} autoFocus
            placeholder={form.type === 'INCOME' ? 'Ex.: Patrocínio do torneio' : 'Ex.: Conserto da rede'}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Valor (R$)" inputMode="numeric" value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: formatBRLInput(parseBRLInput(e.target.value)) }))}
            />
            <DatePicker label="Data" value={form.date} max={today()} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
          </div>
          <Select
            label="Forma de pagamento (opcional)" value={form.method} options={METHOD_OPTIONS}
            onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => !deletingBusy && setDeleting(null)}
        onConfirm={handleDelete}
        loading={deletingBusy}
        title="Excluir lançamento"
        message={`Excluir "${deleting?.description ?? ''}"?`}
        confirmLabel="Excluir"
      />
    </div>
  )
}
