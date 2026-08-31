import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { MapPin, CalendarDays, CheckCircle, Plus, Trash2, CreditCard, QrCode, FileText, ExternalLink } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import toast, { Toaster } from 'react-hot-toast'
import { formatPhone, formatCPFCNPJ } from '../../utils/format'
import { WEEKDAY_LABELS } from '../../constants/shared'
import { publicApi, createPublicMensalista, type PublicMensalistaSlot } from '../../api/public.api'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface PublicCourt {
  id: string
  name: string
  type: string
}

interface TenantInfo {
  name: string
}

type Step = 'form' | 'success'
type BillingType = 'BOLETO' | 'PIX' | 'CREDIT_CARD'

const BILLING_OPTIONS: { value: BillingType; label: string; icon: typeof CreditCard }[] = [
  { value: 'PIX', label: 'PIX', icon: QrCode },
  { value: 'BOLETO', label: 'Boleto', icon: FileText },
  { value: 'CREDIT_CARD', label: 'Cartão', icon: CreditCard },
]

const PAGE_FRAME = 'fixed inset-0 overflow-y-auto overflow-x-hidden overscroll-none touch-pan-y'

export default function PublicMensalistaPage() {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()

  useEffect(() => {
    const { body } = document
    const prevOverflow = body.style.overflow
    const prevOverscroll = body.style.overscrollBehavior
    body.style.overflow = 'hidden'
    body.style.overscrollBehavior = 'none'
    return () => {
      body.style.overflow = prevOverflow
      body.style.overscrollBehavior = prevOverscroll
    }
  }, [])

  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [networkError, setNetworkError] = useState(false)
  const [tenant, setTenant] = useState<TenantInfo | null>(null)
  const [courts, setCourts] = useState<PublicCourt[]>([])

  const [step, setStep] = useState<Step>('form')
  const [courtId, setCourtId] = useState('')
  const [weekdays, setWeekdays] = useState<number[]>([])
  const [slots, setSlots] = useState<PublicMensalistaSlot[]>([{ startTime: '', endTime: '' }])
  const [startDate, setStartDate] = useState(today)
  const [billingType, setBillingType] = useState<BillingType>('PIX')

  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [contactName2, setContactName2] = useState('')
  const [clientPhone2, setClientPhone2] = useState('')
  const [email, setEmail] = useState('')
  const [cpfCnpj, setCpfCnpj] = useState('')
  const [consentGiven, setConsentGiven] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const [resultInvoiceUrl, setResultInvoiceUrl] = useState<string | null>(null)
  const [resultPaymentError, setResultPaymentError] = useState<string | null>(null)

  useEffect(() => {
    if (!slug) return
    setLoading(true)
    publicApi.get(`/public/booking/${slug}`)
      .then((res) => {
        if (!res.data?.tenant) {
          setNetworkError(true)
          return
        }
        setTenant(res.data.tenant)
        const list: PublicCourt[] = res.data.courts ?? []
        setCourts(list)
        if (list.length > 0) setCourtId(list[0].id)
      })
      .catch((err) => {
        if (err?.response?.status === 404) setNotFound(true)
        else setNetworkError(true)
      })
      .finally(() => setLoading(false))
  }, [slug])

  function toggleWeekday(d: number) {
    setWeekdays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)))
  }

  function addSlot() {
    setSlots((prev) => [...prev, { startTime: '', endTime: '' }])
  }

  function removeSlot(i: number) {
    setSlots((prev) => prev.filter((_, idx) => idx !== i))
  }

  function updateSlot(i: number, field: 'startTime' | 'endTime', value: string) {
    setSlots((prev) => prev.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)))
  }

  function validate(): boolean {
    const next: Record<string, string> = {}
    if (!courtId) next.courtId = 'Selecione uma quadra'
    if (weekdays.length === 0) next.weekdays = 'Selecione ao menos um dia da semana'
    slots.forEach((s, i) => {
      if (!s.startTime || !s.endTime) next[`slot-${i}`] = 'Informe início e término'
      else if (s.endTime <= s.startTime) next[`slot-${i}`] = 'Término deve ser depois do início'
    })
    if (!startDate) next.startDate = 'Informe a data de início'
    const trimmedName = clientName.trim()
    if (!trimmedName) next.clientName = 'Nome é obrigatório'
    const phoneDigits = clientPhone.replace(/\D/g, '')
    if (!phoneDigits) next.clientPhone = 'Telefone é obrigatório'
    else if (phoneDigits.length < 10) next.clientPhone = 'Telefone incompleto — informe DDD + número'
    const trimmedEmail = email.trim()
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) next.email = 'E-mail inválido'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit() {
    if (!validate() || !slug) return
    setSubmitting(true)
    try {
      const result = await createPublicMensalista(slug, {
        courtId,
        clientName: clientName.trim(),
        clientPhone,
        contactName2: contactName2.trim() || undefined,
        clientPhone2: clientPhone2.trim() || undefined,
        email: email.trim() || undefined,
        cpfCnpj: cpfCnpj.trim() || undefined,
        weekdays,
        slots,
        startDate,
        billingType,
      })
      setResultInvoiceUrl(result.invoiceUrl ?? null)
      setResultPaymentError(result.paymentError ?? null)
      setStep('success')
    } catch (err) {
      const reason = err as { response?: { data?: { message?: string } } }
      toast.error(reason?.response?.data?.message || 'Erro ao cadastrar mensalista')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className={`${PAGE_FRAME} bg-gray-50 flex items-center justify-center`}>
        <Spinner size="lg" className="text-orange-500" />
      </div>
    )
  }

  if (networkError) {
    return (
      <div className={`${PAGE_FRAME} bg-gray-50 flex flex-col items-center justify-center gap-4 text-gray-500 px-6 text-center`}>
        <MapPin size={48} className="text-gray-300" />
        <p className="text-xl font-semibold">Erro de conexão</p>
        <p className="text-sm">Não foi possível conectar ao servidor. Tente novamente em instantes.</p>
      </div>
    )
  }

  if (notFound || !tenant) {
    return (
      <div className={`${PAGE_FRAME} bg-gray-50 flex flex-col items-center justify-center gap-4 text-gray-500 px-6 text-center`}>
        <MapPin size={48} className="text-gray-300" />
        <p className="text-xl font-semibold">Página não encontrada</p>
        <p className="text-sm">Este link não existe ou foi desativado.</p>
      </div>
    )
  }

  return (
    <div className={`${PAGE_FRAME} bg-gradient-to-b from-orange-50 via-gray-50 to-gray-50`}>
      <Toaster position="top-center" />

      <div className="bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-6 text-center text-white shadow-md">
        <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center mx-auto mb-2">
          <CalendarDays size={24} className="text-white" />
        </div>
        <h1 className="text-xl font-bold">{tenant.name}</h1>
        <p className="text-sm text-white/80">Cadastro de mensalista</p>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6">
        {step === 'form' && (
          <div className="flex flex-col gap-5 pb-6">
            {courts.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-10">Nenhuma quadra disponível no momento.</p>
            ) : (
              <>
                <div>
                  <p className="text-sm font-semibold text-gray-700 mb-1.5">Quadra *</p>
                  <div className="flex flex-wrap gap-2">
                    {courts.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCourtId(c.id)}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                          courtId === c.id
                            ? 'border-orange-500 bg-orange-500 text-white'
                            : 'border-gray-200 bg-white text-gray-600 hover:border-orange-300'
                        }`}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                  {errors.courtId && <p className="text-xs text-red-500 mt-1">{errors.courtId}</p>}
                </div>

                <div>
                  <p className="text-sm font-semibold text-gray-700 mb-1.5">Dias da semana *</p>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAY_LABELS.map((label, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => toggleWeekday(i)}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                          weekdays.includes(i)
                            ? 'border-orange-500 bg-orange-500 text-white'
                            : 'border-gray-200 bg-white text-gray-600 hover:border-orange-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {errors.weekdays && <p className="text-xs text-red-500 mt-1">{errors.weekdays}</p>}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-sm font-semibold text-gray-700">Horário(s) fixo(s) *</p>
                    <button type="button" onClick={addSlot} className="flex items-center gap-1 text-xs text-orange-600 hover:text-orange-700 font-medium">
                      <Plus size={13} /> Adicionar horário
                    </button>
                  </div>
                  <div className="bg-white rounded-2xl border border-gray-200 p-3 flex flex-col gap-2">
                    {slots.map((s, i) => (
                      <div key={i} className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <input
                            type="time"
                            value={s.startTime}
                            onChange={(e) => updateSlot(i, 'startTime', e.target.value)}
                            className="flex-1 px-2 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-orange-400"
                          />
                          <span className="text-gray-400 text-sm">–</span>
                          <input
                            type="time"
                            value={s.endTime}
                            onChange={(e) => updateSlot(i, 'endTime', e.target.value)}
                            className="flex-1 px-2 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-orange-400"
                          />
                          <button
                            type="button"
                            onClick={() => removeSlot(i)}
                            disabled={slots.length === 1}
                            className="p-1.5 text-gray-300 hover:text-red-500 disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                        {errors[`slot-${i}`] && <p className="text-xs text-red-500">{errors[`slot-${i}`]}</p>}
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400 mt-1">O valor de cada horário segue o preço atual da quadra.</p>
                </div>

                <Input
                  label="Data de início *"
                  type="date"
                  min={today}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  error={errors.startDate}
                />

                <h2 className="text-lg font-bold text-gray-800 mt-1">Seus dados</h2>
                <div className="flex flex-col gap-3">
                  <Input
                    label="Nome completo *"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Seu nome"
                    error={errors.clientName}
                    maxLength={120}
                  />
                  <Input
                    label="Telefone *"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(formatPhone(e.target.value))}
                    placeholder="(11) 99999-9999"
                    inputMode="tel"
                    error={errors.clientPhone}
                  />
                  <Input
                    label="E-mail (opcional)"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    type="email"
                    error={errors.email}
                  />
                  <Input
                    label="CPF/CNPJ (opcional)"
                    value={cpfCnpj}
                    onChange={(e) => setCpfCnpj(formatCPFCNPJ(e.target.value))}
                    placeholder="000.000.000-00"
                  />
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col gap-3">
                  <p className="text-sm font-semibold text-gray-700">Segundo contato (opcional)</p>
                  <p className="text-xs text-gray-400 -mt-2">Avisamos esse contato se a cobrança não for paga a tempo, antes de liberar o horário.</p>
                  <Input
                    label="Nome"
                    value={contactName2}
                    onChange={(e) => setContactName2(e.target.value)}
                    placeholder="Nome do segundo contato"
                  />
                  <Input
                    label="Telefone"
                    value={clientPhone2}
                    onChange={(e) => setClientPhone2(formatPhone(e.target.value))}
                    placeholder="(11) 99999-9999"
                    inputMode="tel"
                  />
                </div>

                <div>
                  <p className="text-sm font-semibold text-gray-700 mb-1.5">Forma de pagamento *</p>
                  <div className="grid grid-cols-3 gap-2">
                    {BILLING_OPTIONS.map(({ value, label, icon: Icon }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setBillingType(value)}
                        className={`flex flex-col items-center gap-1 rounded-xl border px-3 py-3 text-sm font-semibold transition-colors ${
                          billingType === value
                            ? 'border-orange-500 bg-orange-50 text-orange-700'
                            : 'border-gray-200 bg-white text-gray-600 hover:border-orange-300'
                        }`}
                      >
                        <Icon size={18} />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => setConsentGiven(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-gray-300 accent-orange-500 shrink-0"
                  />
                  <span className="text-xs text-gray-500 leading-relaxed">
                    Li e concordo com a{' '}
                    <Link to="/privacidade" target="_blank" className="text-orange-600 underline hover:text-orange-700">
                      Política de Privacidade
                    </Link>{' '}
                    e autorizo o uso dos meus dados para este cadastro, conforme a LGPD (Lei nº 13.709/2018).
                  </span>
                </label>

                <Button
                  size="lg"
                  onClick={handleSubmit}
                  loading={submitting}
                  disabled={!clientName.trim() || !clientPhone.trim() || !consentGiven}
                  className="w-full rounded-2xl shadow-lg shadow-orange-500/30 active:scale-[0.98] transition-transform"
                >
                  <CheckCircle size={18} />
                  Confirmar cadastro
                </Button>
              </>
            )}
          </div>
        )}

        {step === 'success' && (
          <div className="flex flex-col items-center gap-6 py-10 text-center">
            <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center">
              <CheckCircle size={40} className="text-green-500" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">Cadastro de mensalista realizado!</h2>
              {resultPaymentError ? (
                <p className="text-gray-500 text-sm">
                  Seu horário foi reservado, mas não conseguimos gerar a cobrança automaticamente. A equipe da arena vai entrar em contato para combinar o pagamento.
                </p>
              ) : billingType === 'BOLETO' ? (
                <p className="text-gray-500 text-sm">
                  O boleto foi enviado para o seu WhatsApp. Você também pode abri-lo abaixo.
                </p>
              ) : (
                <p className="text-gray-500 text-sm">
                  Falta só confirmar o pagamento para garantir seu horário fixo.
                </p>
              )}
            </div>
            {resultInvoiceUrl && (
              <a
                href={resultInvoiceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 w-full max-w-xs justify-center rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 px-5 py-3.5 text-white font-semibold shadow-lg shadow-orange-500/30 active:scale-[0.98] transition-transform"
              >
                Abrir cobrança <ExternalLink size={16} />
              </a>
            )}
            <button
              type="button"
              onClick={() => navigate(`/agendamento/${slug}`)}
              className="text-sm text-orange-600 hover:text-orange-700 font-medium"
            >
              Voltar ao agendamento
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-gray-100 mt-8 py-5 text-center space-y-1">
        <p className="text-xs text-gray-400">Powered by <span className="font-semibold text-gray-500">ArenaHub</span> · MK Sistemas</p>
        <p className="text-xs text-gray-300 space-x-2">
          <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className="hover:text-gray-500 underline transition-colors">Política de Privacidade</Link>
          <span>·</span>
          <Link to="/termos" target="_blank" rel="noopener noreferrer" className="hover:text-gray-500 underline transition-colors">Termos de Uso</Link>
        </p>
      </div>
    </div>
  )
}
