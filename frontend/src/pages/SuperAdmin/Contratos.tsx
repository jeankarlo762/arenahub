import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { FileText, Plus, Download, Send, Copy, Pencil, Trash2, Check, X, CheckCircle2, Clock } from 'lucide-react'
import * as contractsApi from '../../api/contracts.api'
import type { Contract, ContractInput, ContractStatus } from '../../api/contracts.api'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { errMsg } from '../../utils/apiError'
import { SuperAdminLayout } from './SuperAdminLayout'

const inputCls =
  'w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none'

const STATUS: Record<ContractStatus, { label: string; cls: string }> = {
  DRAFT: { label: 'Rascunho', cls: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400' },
  SENT: { label: 'Enviado — aguardando', cls: 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400' },
  SIGNED: { label: 'Assinado', cls: 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400' },
  CANCELLED: { label: 'Cancelado', cls: 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400' },
}

const EMPTY: ContractInput = {
  clientName: '', clientDocument: '', clientEmail: '', clientPhone: '', clientAddress: '',
  title: 'Contrato de Prestação de Serviço', serviceObject: '', monthlyValue: 0,
  paymentDay: undefined, startDate: '', durationMonths: 12, bodyText: '', notes: '',
}

function money(v: string | number): string {
  return `R$ ${Number(v).toFixed(2).replace('.', ',')}`
}

// Máscara de moeda: digita só números, formata como 1.234,56 (sem 0 na frente).
function formatMoneyInput(v: number): string {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function parseMoneyInput(s: string): number {
  const digits = s.replace(/\D/g, '')
  return digits ? Number(digits) / 100 : 0
}

export default function ContratosPage() {
  const [loading, setLoading] = useState(true)
  const [contracts, setContracts] = useState<Contract[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<ContractInput>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    try {
      setContracts(await contractsApi.listContracts())
    } catch {
      toast.error('Erro ao carregar contratos')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  function openNew() {
    setEditingId(null); setForm(EMPTY); setShowForm(true)
  }
  function openEdit(c: Contract) {
    setEditingId(c.id)
    setForm({
      clientName: c.clientName, clientDocument: c.clientDocument ?? '', clientEmail: c.clientEmail ?? '',
      clientPhone: c.clientPhone ?? '', clientAddress: c.clientAddress ?? '', title: c.title,
      serviceObject: c.serviceObject ?? '', monthlyValue: Number(c.monthlyValue),
      paymentDay: c.paymentDay ?? undefined,
      startDate: c.startDate ? c.startDate.slice(0, 10) : '', durationMonths: c.durationMonths ?? undefined,
      bodyText: c.bodyText ?? '', notes: c.notes ?? '',
    })
    setShowForm(true)
  }

  function set<K extends keyof ContractInput>(k: K, v: ContractInput[K]) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  async function handleSave() {
    if (!form.clientName?.trim()) { toast.error('Informe o nome do cliente'); return }
    setSaving(true)
    try {
      if (editingId) {
        await contractsApi.updateContract(editingId, form)
        toast.success('Contrato atualizado')
      } else {
        await contractsApi.createContract(form)
        toast.success('Contrato criado')
      }
      setShowForm(false); setEditingId(null); load()
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Erro ao salvar')
    } finally {
      setSaving(false)
    }
  }

  async function handlePdf(c: Contract) {
    setBusyId(c.id)
    try {
      await contractsApi.downloadContractPdf(c.id, `contrato-${c.clientName}.pdf`)
    } catch {
      toast.error('Erro ao gerar PDF')
    } finally {
      setBusyId(null)
    }
  }

  async function handleSend(c: Contract) {
    if (!c.clientEmail && !c.clientPhone) { toast.error('Adicione e-mail ou telefone do cliente antes de enviar'); return }
    if (!confirm(`Enviar o contrato para ${c.clientName} assinar?`)) return
    setBusyId(c.id)
    try {
      await contractsApi.sendContract(c.id)
      toast.success('Contrato enviado para assinatura')
      load()
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Erro ao enviar (verifique o token do ZapSign)')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(c: Contract) {
    if (!confirm(`Excluir o contrato de ${c.clientName}?`)) return
    setBusyId(c.id)
    try {
      await contractsApi.deleteContract(c.id)
      toast.success('Contrato excluído')
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir')
    } finally {
      setBusyId(null)
    }
  }

  function copyLink(url: string) {
    navigator.clipboard.writeText(url).then(() => toast.success('Link de assinatura copiado'))
  }

  return (
    <SuperAdminLayout
      title="Contratos"
      subtitle="Gere contratos para os comércios e colete a assinatura online"
      action={<Button onClick={openNew}><Plus size={15} /> Novo contrato</Button>}
    >
      {/* Formulário */}
      {showForm && (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 mb-6 max-w-3xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{editingId ? 'Editar contrato' : 'Novo contrato'}</h2>
            <button onClick={() => setShowForm(false)} className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300" aria-label="Fechar"><X size={18} /></button>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Nome / Razão social *"><input className={inputCls} value={form.clientName} onChange={(e) => set('clientName', e.target.value)} /></Field>
            <Field label="CPF / CNPJ"><input className={inputCls} value={form.clientDocument ?? ''} onChange={(e) => set('clientDocument', e.target.value)} /></Field>
            <Field label="E-mail (para assinatura)"><input className={inputCls} value={form.clientEmail ?? ''} onChange={(e) => set('clientEmail', e.target.value)} placeholder="cliente@email.com" /></Field>
            <Field label="Telefone / WhatsApp"><input className={inputCls} value={form.clientPhone ?? ''} onChange={(e) => set('clientPhone', e.target.value)} placeholder="(48) 99999-9999" /></Field>
            <Field label="Endereço" full><input className={inputCls} value={form.clientAddress ?? ''} onChange={(e) => set('clientAddress', e.target.value)} /></Field>
            <Field label="Título do contrato" full><input className={inputCls} value={form.title ?? ''} onChange={(e) => set('title', e.target.value)} /></Field>
            <Field label="Valor mensal">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 dark:text-gray-500 pointer-events-none">R$</span>
                <input inputMode="numeric" className={`${inputCls} pl-9`} value={formatMoneyInput(form.monthlyValue ?? 0)} onChange={(e) => set('monthlyValue', parseMoneyInput(e.target.value))} />
              </div>
            </Field>
            <Field label="Dia de pagamento"><input type="number" min={1} max={31} className={inputCls} value={form.paymentDay ?? ''} onChange={(e) => set('paymentDay', e.target.value ? Number(e.target.value) : undefined)} placeholder="Ex: 10" /></Field>
            <Field label="Vigência (meses)"><input type="number" className={inputCls} value={form.durationMonths ?? ''} onChange={(e) => set('durationMonths', e.target.value ? Number(e.target.value) : undefined)} /></Field>
            <Field label="Início"><input type="date" className={inputCls} value={form.startDate ?? ''} onChange={(e) => set('startDate', e.target.value)} /></Field>
            <Field label="Objeto do contrato" full><textarea rows={2} className={inputCls} value={form.serviceObject ?? ''} onChange={(e) => set('serviceObject', e.target.value)} placeholder="Deixe vazio para usar o texto padrão" /></Field>
            <Field label="Cláusulas (opcional — sobrescreve o modelo padrão)" full><textarea rows={5} className={`${inputCls} font-mono text-xs`} value={form.bodyText ?? ''} onChange={(e) => set('bodyText', e.target.value)} placeholder="Deixe vazio para gerar as cláusulas padrão automaticamente" /></Field>
          </div>
          <div className="flex gap-2 mt-4">
            <Button onClick={handleSave} loading={saving}><Check size={15} /> {editingId ? 'Salvar' : 'Criar contrato'}</Button>
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancelar</Button>
          </div>
        </div>
      )}

      {/* Lista */}
      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3"><Spinner size="md" /><span className="text-sm text-gray-400 dark:text-gray-500">Carregando...</span></div>
      ) : contracts.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-12 text-center">
          <FileText size={40} className="mx-auto text-gray-300 dark:text-gray-600 mb-3" />
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Nenhum contrato ainda</p>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Clique em "Novo contrato" para gerar o primeiro.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {contracts.map((c) => {
            const st = STATUS[c.status]
            const busy = busyId === c.id
            return (
              <div key={c.id} className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-gray-900 dark:text-gray-100 truncate">{c.clientName}</p>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${c.signed ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}>
                      {c.signed ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                      Assinado: {c.signed ? 'Sim' : 'Não'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    {c.clientDocument ? `${c.clientDocument} · ` : ''}{money(c.monthlyValue)}/mês
                    {c.clientEmail ? ` · ${c.clientEmail}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button size="sm" variant="secondary" onClick={() => handlePdf(c)} loading={busy}><Download size={14} /> PDF</Button>
                  {c.status === 'SENT' && c.signUrl && (
                    <Button size="sm" variant="secondary" onClick={() => copyLink(c.signUrl!)}><Copy size={14} /> Link</Button>
                  )}
                  {c.status !== 'SIGNED' && c.status !== 'SENT' && (
                    <Button size="sm" onClick={() => handleSend(c)} loading={busy}><Send size={14} /> Enviar p/ assinar</Button>
                  )}
                  {c.status === 'DRAFT' && (
                    <button onClick={() => openEdit(c)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400" aria-label="Editar"><Pencil size={15} /></button>
                  )}
                  {c.status !== 'SIGNED' && (
                    <button onClick={() => handleDelete(c)} className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 dark:text-red-400" aria-label="Excluir"><Trash2 size={15} /></button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </SuperAdminLayout>
  )
}

function Field({ label, full, children }: { label: string; full?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex flex-col gap-1 ${full ? 'sm:col-span-2' : ''}`}>
      <label className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</label>
      {children}
    </div>
  )
}
