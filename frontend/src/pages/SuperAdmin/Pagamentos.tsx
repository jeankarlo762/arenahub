import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Wallet, Plus, CheckCircle2, Clock, AlertTriangle, Check, X } from 'lucide-react'
import * as paymentsApi from '../../api/payments.api'
import type { TenantPaymentRow, SubaccountInput } from '../../api/payments.api'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { isValidCPFOrCNPJ } from '../../utils/format'
import { errMsg } from '../../utils/apiError'
import { SuperAdminLayout } from './SuperAdminLayout'

const inputCls =
  'w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const STATUS: Record<string, { label: string; cls: string; icon: typeof CheckCircle2 }> = {
  ACTIVE: { label: 'Ativa', cls: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400', icon: CheckCircle2 },
  PENDING: { label: 'Pendente', cls: 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400', icon: Clock },
  ERROR: { label: 'Erro', cls: 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400', icon: AlertTriangle },
  NONE: { label: 'Sem conta', cls: 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400', icon: Clock },
}

const EMPTY: SubaccountInput = {
  name: '', email: '', cpfCnpj: '', mobilePhone: '', incomeValue: 0,
  address: '', addressNumber: '', province: '', postalCode: '', birthDate: '',
}

export default function PagamentosPage() {
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<TenantPaymentRow[]>([])
  const [formFor, setFormFor] = useState<TenantPaymentRow | null>(null)
  const [form, setForm] = useState<SubaccountInput>(EMPTY)
  const [saving, setSaving] = useState(false)

  async function load() {
    setLoading(true)
    try {
      setRows(await paymentsApi.listPaymentAccounts())
    } catch {
      toast.error('Erro ao carregar contas de pagamento')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  function openForm(row: TenantPaymentRow) {
    setFormFor(row)
    setForm({ ...EMPTY, name: row.name, email: row.email })
  }
  function set<K extends keyof SubaccountInput>(k: K, v: SubaccountInput[K]) {
    setForm((f) => ({ ...f, [k]: v }))
  }
  const isCnpj = form.cpfCnpj.replace(/\D/g, '').length === 14

  async function handleCreate() {
    if (!formFor) return
    if (!form.name.trim()) { toast.error('Informe o nome / razão social'); return }
    if (!form.email.trim() || !EMAIL_REGEX.test(form.email.trim())) { toast.error('Informe um e-mail válido'); return }
    if (!isValidCPFOrCNPJ(form.cpfCnpj)) { toast.error('CPF/CNPJ inválido'); return }
    if (!form.mobilePhone.trim()) { toast.error('Informe o celular'); return }
    if (form.postalCode.replace(/\D/g, '').length !== 8) { toast.error('CEP inválido'); return }
    if (!form.address.trim()) { toast.error('Informe o endereço'); return }
    if (!form.addressNumber.trim()) { toast.error('Informe o número'); return }
    if (!form.province.trim()) { toast.error('Informe o bairro'); return }
    if (!form.incomeValue || form.incomeValue <= 0) { toast.error('Informe o faturamento/renda mensal'); return }
    if (!isCnpj && !form.birthDate) { toast.error('Data de nascimento é obrigatória para CPF'); return }
    setSaving(true)
    try {
      await paymentsApi.createSubaccount(formFor.tenantId, form)
      toast.success('Conta de pagamento criada')
      setFormFor(null); load()
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Erro ao criar conta (verifique a API key CNPJ do Asaas em Integrações)')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SuperAdminLayout title="Pagamentos" subtitle="Conta de pagamento (Asaas) de cada arena — o dinheiro vai direto pro dono">
      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3"><Spinner size="md" /><span className="text-sm text-gray-400 dark:text-gray-500">Carregando...</span></div>
      ) : (
        <div className="flex flex-col gap-6 max-w-4xl">
          <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/60 rounded-xl p-4 text-sm text-blue-800 dark:text-blue-300">
            Cada arena tem uma <strong>subconta Asaas</strong> criada pela MK (conta raiz CNPJ). As cobranças (PIX no link público e mensalistas) caem <strong>direto na conta da arena</strong>. Exige a API key CNPJ configurada em <strong>Integrações</strong>.
          </div>

          {rows.length === 0 ? (
            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-10 text-center text-sm text-gray-500 dark:text-gray-400">Nenhuma arena cadastrada.</div>
          ) : (
            <div className="flex flex-col gap-3">
              {rows.map((r) => {
                const st = STATUS[r.payment.status] ?? STATUS.NONE
                const Icon = st.icon
                return (
                  <div key={r.tenantId} className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${r.payment.configured ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500'}`}>
                      <Wallet size={20} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-gray-900 dark:text-gray-100 truncate">{r.name}</p>
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${st.cls}`}><Icon size={12} /> {st.label}</span>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {r.email}
                        {r.payment.walletId ? ` · wallet ${r.payment.walletId.slice(0, 8)}...` : ''}
                        {r.payment.lastError ? ` · ${r.payment.lastError}` : ''}
                      </p>
                    </div>
                    {!r.payment.configured && (
                      <Button size="sm" onClick={() => openForm(r)}><Plus size={14} /> Criar conta</Button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal do formulário */}
      {formFor && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setFormFor(null)}>
          <div className="bg-white dark:bg-gray-900 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Conta de pagamento — {formFor.name}</h2>
              <button onClick={() => setFormFor(null)} className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300" aria-label="Fechar"><X size={18} /></button>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <F label="Nome / Razão social *"><input className={inputCls} value={form.name} onChange={(e) => set('name', e.target.value)} /></F>
              <F label="E-mail *"><input className={inputCls} value={form.email} onChange={(e) => set('email', e.target.value)} /></F>
              <F label="CPF / CNPJ *"><input className={inputCls} value={form.cpfCnpj} onChange={(e) => set('cpfCnpj', e.target.value)} placeholder="só números" /></F>
              <F label="Celular *"><input className={inputCls} value={form.mobilePhone} onChange={(e) => set('mobilePhone', e.target.value)} placeholder="48991221256" /></F>
              {isCnpj ? (
                <F label="Tipo de empresa">
                  <select className={`${inputCls} bg-white dark:bg-gray-800`} value={form.companyType ?? 'LIMITED'} onChange={(e) => set('companyType', e.target.value as SubaccountInput['companyType'])}>
                    <option value="MEI">MEI</option>
                    <option value="LIMITED">LTDA</option>
                    <option value="INDIVIDUAL">Individual/EI</option>
                    <option value="ASSOCIATION">Associação</option>
                  </select>
                </F>
              ) : (
                <F label="Data de nascimento *"><input type="date" className={inputCls} value={form.birthDate ?? ''} onChange={(e) => set('birthDate', e.target.value)} /></F>
              )}
              <F label="Faturamento/renda mensal (R$) *"><input type="number" className={inputCls} value={form.incomeValue || ''} onChange={(e) => set('incomeValue', Number(e.target.value))} /></F>
              <F label="CEP *"><input className={inputCls} value={form.postalCode} onChange={(e) => set('postalCode', e.target.value)} placeholder="88010000" /></F>
              <F label="Endereço *"><input className={inputCls} value={form.address} onChange={(e) => set('address', e.target.value)} /></F>
              <F label="Número *"><input className={inputCls} value={form.addressNumber} onChange={(e) => set('addressNumber', e.target.value)} /></F>
              <F label="Bairro *"><input className={inputCls} value={form.province} onChange={(e) => set('province', e.target.value)} /></F>
            </div>
            <div className="flex gap-2 mt-5">
              <Button onClick={handleCreate} loading={saving}><Check size={15} /> Criar conta de pagamento</Button>
              <Button variant="secondary" onClick={() => setFormFor(null)}>Cancelar</Button>
            </div>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</label>
      {children}
    </div>
  )
}
