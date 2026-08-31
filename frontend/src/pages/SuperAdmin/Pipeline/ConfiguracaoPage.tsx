import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ArrowLeft, Plus, Trash2, Upload, AlertTriangle, Info } from 'lucide-react'
import { SuperAdminLayout } from '../SuperAdminLayout'
import { Spinner } from '../../../components/ui/Spinner'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import * as pipelineApi from '../../../api/pipeline.api'
import * as briefingApi from '../../../api/briefing.api'
import {
  PipelineLead, ProvisionCourtInput, ProvisionBusinessHour, ProvisionFee,
  ProvisionBarProduct, ImportPreviewRow, ProvisionUser, ProvisionTimePeriod, ProvisionCoupon,
} from '../../../types/pipeline'

const DAY_NAMES = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']
const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const METHOD_LABELS: Record<string, string> = {
  CASH: 'Dinheiro', CREDIT_CARD: 'Cartão de Crédito', DEBIT_CARD: 'Cartão de Débito', PIX: 'PIX', TRANSFER: 'Transferência',
}
const ROLE_LABELS: Record<string, string> = { ADMIN: 'Administrador', OPERATOR: 'Operador' }
const PAYMENT_METHODS = ['CASH', 'CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'TRANSFER'] as const
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function errMsg(err: unknown): string | undefined {
  return err && typeof err === 'object' && 'response' in err
    ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
    : undefined
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</p>
        {subtitle && <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      <div className="px-6 py-5 flex flex-col gap-3">{children}</div>
    </div>
  )
}

export default function PipelineConfiguracaoPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [lead, setLead] = useState<PipelineLead | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')

  const [courts, setCourts] = useState<ProvisionCourtInput[]>([{ name: '', type: '', pricePerSlot: 0, slotMinutes: 60 }])
  const [hours, setHours] = useState<ProvisionBusinessHour[]>(
    Array.from({ length: 7 }, (_, d) => ({ dayOfWeek: d, openTime: '08:00', closeTime: '22:00', active: true })),
  )
  const [fees, setFees] = useState<ProvisionFee[]>(PAYMENT_METHODS.map((method) => ({ method, feePercent: 0 })))
  const [barCategories, setBarCategories] = useState<string[]>([])
  const [barProducts, setBarProducts] = useState<ProvisionBarProduct[]>([])
  const [additionalUsers, setAdditionalUsers] = useState<ProvisionUser[]>([])
  const [timePeriods, setTimePeriods] = useState<ProvisionTimePeriod[]>([])
  const [coupons, setCoupons] = useState<ProvisionCoupon[]>([])

  const [importedClients, setImportedClients] = useState<ImportPreviewRow[]>([])
  const [importing, setImporting] = useState(false)

  // Quando o form vem pré-populado a partir de um BriefingResponse TECNICO
  // enviado pelo próprio cliente — mostra o aviso no topo. null = form vazio,
  // como sempre foi (nenhum briefing técnico respondido ainda).
  const [prefilledFrom, setPrefilledFrom] = useState<{ contactName: string; submittedAt: string } | null>(null)

  useEffect(() => {
    if (!id) {
      toast.error('Lead inválido')
      navigate('/superadmin/pipeline')
      return
    }
    pipelineApi.getLead(id).then((l) => {
      setLead(l)
      setAdminEmail(l.email)
      setAdminName(l.contactName)
      // Arena já configurada — o form nem é exibido, não vale a pena buscar o briefing.
      if (!l.tenantId) applyTecnicoBriefing(id, l.contactName)
    }).catch(() => toast.error('Erro ao carregar lead')).finally(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, navigate])

  // Busca a resposta TECNICO mais recente do lead (se houver) e pré-popula
  // quadras/horários/taxas/bar a partir dos 4 campos especiais do template —
  // a equipe MK segue revisando/editando tudo antes de confirmar; nada é
  // enviado automaticamente. Falha aqui é silenciosa: é só um atalho, o form
  // sempre pode ser preenchido do zero como antes.
  async function applyTecnicoBriefing(leadId: string, contactName: string) {
    try {
      const responses = await briefingApi.getLeadResponses(leadId)
      const tecnico = responses.find((r) => r.type === 'TECNICO')
      if (!tecnico) return
      const template = await briefingApi.getTemplate(tecnico.templateId)

      const courtsField = template.fields.find((f) => f.fieldType === 'COURTS_LIST')
      const hoursField = template.fields.find((f) => f.fieldType === 'BUSINESS_HOURS')
      const feesField = template.fields.find((f) => f.fieldType === 'PAYMENT_FEES')
      const productsField = template.fields.find((f) => f.fieldType === 'BAR_PRODUCTS')
      const categoriesField = template.fields.find((f) => f.fieldType === 'BAR_CATEGORIES')
      const usersField = template.fields.find((f) => f.fieldType === 'USERS')
      const periodsField = template.fields.find((f) => f.fieldType === 'TIME_PERIODS')
      const couponsField = template.fields.find((f) => f.fieldType === 'COUPONS')

      let applied = false

      if (courtsField) {
        const value = tecnico.answers[courtsField.id] as ProvisionCourtInput[] | undefined
        if (Array.isArray(value) && value.length > 0) {
          setCourts(value)
          applied = true
        }
      }

      if (hoursField) {
        const value = tecnico.answers[hoursField.id] as ProvisionBusinessHour[] | undefined
        if (Array.isArray(value) && value.length === 7) {
          setHours([...value].sort((a, b) => a.dayOfWeek - b.dayOfWeek))
          applied = true
        }
      }

      if (feesField) {
        const value = tecnico.answers[feesField.id] as ProvisionFee[] | undefined
        if (Array.isArray(value) && value.length > 0) {
          setFees((prev) => prev.map((f) => {
            const match = value.find((v) => v.method === f.method)
            return match ? { ...f, feePercent: match.feePercent } : f
          }))
          applied = true
        }
      }

      if (productsField) {
        const value = tecnico.answers[productsField.id] as ProvisionBarProduct[] | undefined
        if (Array.isArray(value) && value.length > 0) {
          setBarProducts(value)
          const categories = [...new Set(value.map((p) => p.category).filter((c): c is string => !!c))]
          if (categories.length > 0) setBarCategories(categories)
          applied = true
        }
      }

      // Categorias explícitas do briefing têm prioridade sobre as inferidas
      // dos produtos acima (mescla sem duplicar).
      if (categoriesField) {
        const value = tecnico.answers[categoriesField.id] as string[] | undefined
        if (Array.isArray(value) && value.length > 0) {
          setBarCategories((prev) => [...new Set([...prev, ...value])])
          applied = true
        }
      }

      // Usuários vêm sem senha (o lead não define senha de terceiros) — a
      // equipe MK preenche a senha de cada um antes de confirmar.
      if (usersField) {
        const value = tecnico.answers[usersField.id] as { name: string; email: string; role: 'ADMIN' | 'OPERATOR' }[] | undefined
        if (Array.isArray(value) && value.length > 0) {
          setAdditionalUsers(value.map((u) => ({ ...u, password: '' })))
          applied = true
        }
      }

      if (periodsField) {
        const value = tecnico.answers[periodsField.id] as ProvisionTimePeriod[] | undefined
        if (Array.isArray(value) && value.length > 0) {
          setTimePeriods(value)
          applied = true
        }
      }

      if (couponsField) {
        const value = tecnico.answers[couponsField.id] as ProvisionCoupon[] | undefined
        if (Array.isArray(value) && value.length > 0) {
          setCoupons(value)
          applied = true
        }
      }

      if (applied) setPrefilledFrom({ contactName, submittedAt: tecnico.submittedAt })
    } catch {
      // Pré-preenchimento é um atalho opcional — nunca deve bloquear a página.
    }
  }

  function updateHour<K extends keyof ProvisionBusinessHour>(day: number, key: K, value: ProvisionBusinessHour[K]) {
    setHours((prev) => prev.map((h) => (h.dayOfWeek === day ? { ...h, [key]: value } : h)))
  }

  function updateFee(method: string, feePercent: number) {
    setFees((prev) => prev.map((f) => (f.method === method ? { ...f, feePercent } : f)))
  }

  function addCourt() {
    setCourts((prev) => [...prev, { name: '', type: '', pricePerSlot: 0, slotMinutes: 60 }])
  }
  function updateCourt(idx: number, patch: Partial<ProvisionCourtInput>) {
    setCourts((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)))
  }
  function removeCourt(idx: number) {
    setCourts((prev) => prev.filter((_, i) => i !== idx))
  }

  function addCategory() {
    setBarCategories((prev) => [...prev, ''])
  }
  function updateCategory(idx: number, value: string) {
    setBarCategories((prev) => prev.map((c, i) => (i === idx ? value : c)))
  }
  function removeCategory(idx: number) {
    const removed = barCategories[idx]
    setBarCategories((prev) => prev.filter((_, i) => i !== idx))
    setBarProducts((prev) => prev.map((p) => (p.category === removed ? { ...p, category: undefined } : p)))
  }

  function addProduct() {
    setBarProducts((prev) => [...prev, { name: '', price: 0, costPrice: 0 }])
  }
  function updateProduct(idx: number, patch: Partial<ProvisionBarProduct>) {
    setBarProducts((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)))
  }
  function removeProduct(idx: number) {
    setBarProducts((prev) => prev.filter((_, i) => i !== idx))
  }

  function addUser() {
    setAdditionalUsers((prev) => [...prev, { name: '', email: '', password: '', role: 'OPERATOR' }])
  }
  function updateUser(idx: number, patch: Partial<ProvisionUser>) {
    setAdditionalUsers((prev) => prev.map((u, i) => (i === idx ? { ...u, ...patch } : u)))
  }
  function removeUser(idx: number) {
    setAdditionalUsers((prev) => prev.filter((_, i) => i !== idx))
  }

  function addPeriod() {
    setTimePeriods((prev) => [...prev, { startTime: '18:00', endTime: '22:00', premium: false, weekdays: [] }])
  }
  function updatePeriod(idx: number, patch: Partial<ProvisionTimePeriod>) {
    setTimePeriods((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)))
  }
  function togglePeriodWeekday(idx: number, day: number) {
    setTimePeriods((prev) => prev.map((p, i) => {
      if (i !== idx) return p
      const current = p.weekdays ?? []
      const next = current.includes(day) ? current.filter((d) => d !== day) : [...current, day].sort()
      return { ...p, weekdays: next }
    }))
  }
  function removePeriod(idx: number) {
    setTimePeriods((prev) => prev.filter((_, i) => i !== idx))
  }

  function addCoupon() {
    setCoupons((prev) => [...prev, { code: '', discountPercent: 10 }])
  }
  function updateCoupon(idx: number, patch: Partial<ProvisionCoupon>) {
    setCoupons((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)))
  }
  function removeCoupon(idx: number) {
    setCoupons((prev) => prev.filter((_, i) => i !== idx))
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImporting(true)
    try {
      const rows = await pipelineApi.importPreview(file)
      setImportedClients(rows)
      toast.success(`${rows.length} cliente(s) encontrados na planilha`)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao ler planilha')
    } finally {
      setImporting(false)
    }
  }

  function updateImportedClient(idx: number, patch: Partial<ImportPreviewRow>) {
    setImportedClients((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)))
  }
  function removeImportedClient(idx: number) {
    setImportedClients((prev) => prev.filter((_, i) => i !== idx))
  }

  async function handleSubmit() {
    if (!id) return
    const validCourts = courts.filter((c) => c.name.trim() && c.type.trim())
    if (validCourts.length === 0) {
      toast.error('Cadastre ao menos uma quadra')
      return
    }
    if (!adminName.trim()) {
      toast.error('Informe o nome do admin')
      return
    }
    if (!adminEmail.trim() || !EMAIL_REGEX.test(adminEmail.trim())) {
      toast.error('Informe um e-mail de login válido para o admin')
      return
    }
    if (adminPassword.length < 6) {
      toast.error('A senha do admin deve ter no mínimo 6 caracteres')
      return
    }
    const validUsers = additionalUsers.filter((u) => u.name.trim() || u.email.trim())
    for (const u of validUsers) {
      if (!u.name.trim() || !EMAIL_REGEX.test(u.email.trim()) || u.password.length < 6) {
        toast.error('Revise os usuários: nome, e-mail válido e senha (mín. 6 caracteres) são obrigatórios')
        return
      }
    }
    const validPeriods = timePeriods.filter((p) => p.startTime && p.endTime)
    for (const p of validPeriods) {
      if (p.startTime >= p.endTime) {
        toast.error('Em uma faixa de horário, o fim deve ser depois do início')
        return
      }
    }
    const validCoupons = coupons.filter((c) => c.code.trim())
    for (const c of validCoupons) {
      if (!/^[A-Z0-9-]{3,24}$/.test(c.code.trim()) || !(c.discountPercent > 0 && c.discountPercent <= 100)) {
        toast.error('Revise os cupons: código (3-24 letras/números maiúsculos) e desconto entre 1-100%')
        return
      }
    }

    setSubmitting(true)
    try {
      await pipelineApi.provisionLead(id, {
        adminName,
        adminEmail,
        adminPassword,
        courts: validCourts,
        businessHours: hours,
        paymentFees: fees,
        barCategories: barCategories.filter((c) => c.trim()),
        barProducts: barProducts.filter((p) => p.name.trim()).map((p) => ({ ...p, category: p.category || undefined })),
        clients: importedClients.filter((c) => c.firstName.trim()).map(({ firstName, lastName, phone }) => ({ firstName, lastName, phone })),
        additionalUsers: validUsers.map((u) => ({ ...u, email: u.email.trim().toLowerCase() })),
        timePeriods: validPeriods,
        coupons: validCoupons.map((c) => ({ ...c, code: c.code.trim().toUpperCase() })),
      })
      toast.success('Arena configurada com sucesso!')
      navigate('/superadmin/pipeline')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao provisionar — corrija e tente novamente')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading || !lead) {
    return (
      <SuperAdminLayout title="Configuração" subtitle="Carregando...">
        <div className="flex items-center justify-center py-16"><Spinner size="md" /></div>
      </SuperAdminLayout>
    )
  }

  if (lead.tenantId) {
    return (
      <SuperAdminLayout
        title={`Configuração — ${lead.arenaName}`}
        subtitle="Esta arena já foi configurada"
        action={
          <Link to="/superadmin/pipeline" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700">
            <ArrowLeft size={15} /> Voltar ao pipeline
          </Link>
        }
      >
        <div className="max-w-3xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-2xl p-6 flex items-start gap-3">
          <AlertTriangle size={20} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-800 dark:text-amber-300">
            <p className="font-semibold mb-1">Esta arena já foi configurada</p>
            <p>O provisionamento (admin, quadras, horários, taxas) já foi feito para "{lead.arenaName}". Reenviar o briefing criaria dados duplicados. Para ajustar algo, use a Gestão de Tenants.</p>
          </div>
        </div>
      </SuperAdminLayout>
    )
  }

  return (
    <SuperAdminLayout
      title={`Configuração — ${lead.arenaName}`}
      subtitle="Preencha o briefing completo. Ao enviar, tudo é criado de uma vez: arena, admin, quadras, horários, taxas, bar e clientes."
      action={
        <Link to="/superadmin/pipeline" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700">
          <ArrowLeft size={15} /> Voltar ao pipeline
        </Link>
      }
    >
      <div className="flex flex-col gap-6 max-w-3xl">
        {prefilledFrom && (
          <div className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 p-4 flex items-start gap-3">
            <Info size={20} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <p className="text-sm text-blue-800 dark:text-blue-300">
              Pré-preenchido a partir do briefing técnico enviado por <strong>{prefilledFrom.contactName}</strong> em{' '}
              {new Date(prefilledFrom.submittedAt).toLocaleDateString('pt-BR')} — revise antes de confirmar.
            </p>
          </div>
        )}

        <Section title="Acesso do administrador" subtitle="Credenciais de login que serão criadas para a arena">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Nome do admin" value={adminName} onChange={(e) => setAdminName(e.target.value)} />
            <Input label="Email de login" type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} />
          </div>
          <Input label="Senha" type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="Mínimo 6 caracteres" />
        </Section>

        <Section title="Quadras" subtitle="Ao menos uma quadra é obrigatória">
          {courts.map((court, idx) => (
            <div key={idx} className="flex items-end gap-2 flex-wrap p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700">
              <Input label="Nome" value={court.name} onChange={(e) => updateCourt(idx, { name: e.target.value })} className="w-40" />
              <Input label="Tipo" value={court.type} onChange={(e) => updateCourt(idx, { type: e.target.value })} placeholder="Society, Beach Tennis..." className="w-40" />
              <Input label="Preço/horário" type="number" step="0.01" value={court.pricePerSlot} onChange={(e) => updateCourt(idx, { pricePerSlot: Number(e.target.value) })} className="w-32" />
              <Input label="Duração (min)" type="number" value={court.slotMinutes} onChange={(e) => updateCourt(idx, { slotMinutes: Number(e.target.value) })} className="w-28" />
              <button onClick={() => removeCourt(idx)} className="p-2 text-gray-400 hover:text-red-600" title="Remover quadra">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={addCourt} className="self-start"><Plus size={14} /> Adicionar quadra</Button>
        </Section>

        <Section title="Horário de funcionamento" subtitle="Vale para todas as quadras">
          {hours.map((h) => (
            <div key={h.dayOfWeek} className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 dark:border-gray-700 flex-wrap">
              <label className="flex items-center gap-2 w-36 shrink-0 cursor-pointer">
                <input type="checkbox" checked={h.active} onChange={(e) => updateHour(h.dayOfWeek, 'active', e.target.checked)} className="w-4 h-4 rounded accent-orange-500" />
                <span className="text-sm text-gray-700 dark:text-gray-200">{DAY_NAMES[h.dayOfWeek]}</span>
              </label>
              {h.active && (
                <div className="flex items-center gap-2">
                  <input type="time" value={h.openTime} onChange={(e) => updateHour(h.dayOfWeek, 'openTime', e.target.value)} className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-sm" />
                  <span className="text-gray-400 text-sm">até</span>
                  <input type="time" value={h.closeTime} onChange={(e) => updateHour(h.dayOfWeek, 'closeTime', e.target.value)} className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-sm" />
                </div>
              )}
            </div>
          ))}
        </Section>

        <Section title="Taxas de pagamento" subtitle="Percentual cobrado por forma de pagamento">
          <div className="grid grid-cols-2 gap-3">
            {fees.map((f) => (
              <div key={f.method} className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-gray-100 dark:border-gray-700">
                <span className="text-sm text-gray-700 dark:text-gray-200">{METHOD_LABELS[f.method]}</span>
                <div className="relative w-24">
                  <input type="number" min={0} max={100} step={0.1} value={f.feePercent} onChange={(e) => updateFee(f.method, Number(e.target.value))} className="w-full pr-6 py-1.5 pl-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-right" />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">%</span>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Bar" subtitle="Categorias e produtos (opcional)">
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-gray-500">Categorias</p>
            {barCategories.map((cat, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input value={cat} onChange={(e) => updateCategory(idx, e.target.value)} placeholder="Bebidas, Lanches..." className="flex-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-1.5 text-sm" />
                <button onClick={() => removeCategory(idx)} className="p-1.5 text-gray-400 hover:text-red-600"><Trash2 size={14} /></button>
              </div>
            ))}
            <Button variant="secondary" size="sm" onClick={addCategory} className="self-start"><Plus size={14} /> Adicionar categoria</Button>
          </div>

          <div className="flex flex-col gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
            <p className="text-xs font-medium text-gray-500">Produtos</p>
            {barProducts.map((p, idx) => (
              <div key={idx} className="flex items-end gap-2 flex-wrap p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700">
                <Input label="Nome" value={p.name} onChange={(e) => updateProduct(idx, { name: e.target.value })} className="w-40" />
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Categoria</label>
                  <select value={p.category ?? ''} onChange={(e) => updateProduct(idx, { category: e.target.value || undefined })} className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm w-32">
                    <option value="">—</option>
                    {barCategories.filter(Boolean).map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <Input label="Preço" type="number" step="0.01" value={p.price} onChange={(e) => updateProduct(idx, { price: Number(e.target.value) })} className="w-24" />
                <Input label="Custo" type="number" step="0.01" value={p.costPrice} onChange={(e) => updateProduct(idx, { costPrice: Number(e.target.value) })} className="w-24" />
                <button onClick={() => removeProduct(idx)} className="p-2 text-gray-400 hover:text-red-600"><Trash2 size={16} /></button>
              </div>
            ))}
            <Button variant="secondary" size="sm" onClick={addProduct} className="self-start"><Plus size={14} /> Adicionar produto</Button>
          </div>
        </Section>

        <Section title="Usuários adicionais" subtitle="Além do admin principal acima (opcional) — defina a senha de cada um">
          {additionalUsers.map((u, idx) => (
            <div key={idx} className="flex items-end gap-2 flex-wrap p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700">
              <Input label="Nome" value={u.name} onChange={(e) => updateUser(idx, { name: e.target.value })} className="w-40" />
              <Input label="E-mail" type="email" value={u.email} onChange={(e) => updateUser(idx, { email: e.target.value })} className="w-48" />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Cargo</label>
                <select
                  value={u.role}
                  onChange={(e) => updateUser(idx, { role: e.target.value as 'ADMIN' | 'OPERATOR' })}
                  className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm w-36"
                >
                  {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <Input label="Senha" type="password" value={u.password} onChange={(e) => updateUser(idx, { password: e.target.value })} placeholder="Mínimo 6 caracteres" className="w-40" />
              <button onClick={() => removeUser(idx)} className="p-2 text-gray-400 hover:text-red-600" title="Remover usuário">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={addUser} className="self-start"><Plus size={14} /> Adicionar usuário</Button>
        </Section>

        <Section title="Faixas de horário" subtitle="Horário mais desejado / promoções, aplicadas a todas as quadras (opcional)">
          {timePeriods.map((p, idx) => (
            <div key={idx} className="flex flex-col gap-2 p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700">
              <div className="flex items-end gap-2 flex-wrap">
                <Input label="Início" type="time" value={p.startTime} onChange={(e) => updatePeriod(idx, { startTime: e.target.value })} className="w-28" />
                <Input label="Fim" type="time" value={p.endTime} onChange={(e) => updatePeriod(idx, { endTime: e.target.value })} className="w-28" />
                <Input label="Nome (opcional)" value={p.label ?? ''} onChange={(e) => updatePeriod(idx, { label: e.target.value })} className="w-48" />
                <Input label="Valor (R$)" type="number" step="0.01" value={p.price ?? ''} onChange={(e) => updatePeriod(idx, { price: e.target.value === '' ? undefined : Number(e.target.value) })} className="w-28" />
                <Input label="Promo (R$)" type="number" step="0.01" value={p.promoPrice ?? ''} onChange={(e) => updatePeriod(idx, { promoPrice: e.target.value === '' ? undefined : Number(e.target.value) })} className="w-28" />
                <button onClick={() => removePeriod(idx)} className="p-2 text-gray-400 hover:text-red-600" title="Remover faixa">
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_SHORT.map((label, day) => {
                    const on = (p.weekdays ?? []).includes(day)
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => togglePeriodWeekday(idx, day)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${on ? 'bg-orange-500 border-orange-500 text-white' : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'}`}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input type="checkbox" checked={!!p.premium} onChange={(e) => updatePeriod(idx, { premium: e.target.checked })} className="w-4 h-4 rounded accent-orange-500" />
                  <span className="text-sm text-gray-700 dark:text-gray-300">Destaque (mais desejado)</span>
                </label>
              </div>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={addPeriod} className="self-start"><Plus size={14} /> Adicionar faixa</Button>
        </Section>

        <Section title="Cupons" subtitle="Cupons de desconto já cadastrados de saída (opcional)">
          {coupons.map((c, idx) => (
            <div key={idx} className="flex items-end gap-2 flex-wrap p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700">
              <Input label="Código" value={c.code} onChange={(e) => updateCoupon(idx, { code: e.target.value.toUpperCase().replace(/\s+/g, '') })} className="w-36 font-mono uppercase" />
              <Input label="Desconto (%)" type="number" min={1} max={100} value={c.discountPercent} onChange={(e) => updateCoupon(idx, { discountPercent: Number(e.target.value) })} className="w-28" />
              <Input label="Valor mínimo (R$)" type="number" step="0.01" value={c.minAmount ?? ''} onChange={(e) => updateCoupon(idx, { minAmount: e.target.value === '' ? undefined : Number(e.target.value) })} className="w-32" />
              <Input label="Expira em" type="date" value={c.expiresAt ?? ''} onChange={(e) => updateCoupon(idx, { expiresAt: e.target.value || undefined })} className="w-40" />
              <button onClick={() => removeCoupon(idx)} className="p-2 text-gray-400 hover:text-red-600" title="Remover cupom">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={addCoupon} className="self-start"><Plus size={14} /> Adicionar cupom</Button>
        </Section>

        <Section title="Importar clientes" subtitle="Planilha .csv ou .xlsx com nome e telefone (opcional)">
          <label className="inline-flex items-center gap-2 self-start px-4 py-2 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 text-sm text-gray-600 dark:text-gray-300 cursor-pointer hover:border-orange-400 hover:text-orange-600 transition-colors">
            {importing ? <Spinner size="sm" /> : <Upload size={16} />}
            Escolher planilha
            <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleFileChange} disabled={importing} />
          </label>

          {importedClients.length > 0 && (
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-400 border-b border-gray-100 dark:border-gray-800">
                    <th className="py-2 pr-2">Nome</th>
                    <th className="py-2 pr-2">Sobrenome</th>
                    <th className="py-2 pr-2">Telefone</th>
                    <th className="py-2 pr-2"></th>
                    <th className="py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {importedClients.map((c, idx) => (
                    <tr key={idx} className="border-b border-gray-50 dark:border-gray-800">
                      <td className="py-1.5 pr-2">
                        <input value={c.firstName} onChange={(e) => updateImportedClient(idx, { firstName: e.target.value })} className="w-full rounded border border-gray-200 dark:border-gray-700 bg-transparent px-2 py-1" />
                      </td>
                      <td className="py-1.5 pr-2">
                        <input value={c.lastName} onChange={(e) => updateImportedClient(idx, { lastName: e.target.value })} className="w-full rounded border border-gray-200 dark:border-gray-700 bg-transparent px-2 py-1" />
                      </td>
                      <td className="py-1.5 pr-2">
                        <input value={c.phone ?? ''} onChange={(e) => updateImportedClient(idx, { phone: e.target.value })} className="w-full rounded border border-gray-200 dark:border-gray-700 bg-transparent px-2 py-1" />
                      </td>
                      <td className="py-1.5 pr-2">
                        {c.warnings.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-amber-600 text-xs" title={c.warnings.join(', ')}>
                            <AlertTriangle size={12} /> revisar
                          </span>
                        )}
                      </td>
                      <td className="py-1.5">
                        <button onClick={() => removeImportedClient(idx)} className="p-1 text-gray-400 hover:text-red-600"><Trash2 size={13} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <div className="flex justify-end gap-3 pb-8">
          <Button variant="secondary" onClick={() => navigate('/superadmin/pipeline')}>Cancelar</Button>
          <Button onClick={handleSubmit} loading={submitting}>Configurar e criar arena</Button>
        </div>
      </div>
    </SuperAdminLayout>
  )
}
