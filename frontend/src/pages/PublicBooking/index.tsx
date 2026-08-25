import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { MapPin, Clock, ChevronLeft, CalendarDays, CheckCircle, Check, Crown, Tag } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import toast, { Toaster } from 'react-hot-toast'
import { formatPhone } from '../../utils/format'
import {
  publicApi,
  createBookingBatchWithCoupon,
  validateCoupon,
  listPublicPromotions,
  type PublicCouponResult,
  type PublicPromotion,
} from '../../api/public.api'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** URL pública dos bytes de uma foto de quadra (rota sem autenticação). */
function publicCourtPhotoUrl(photoId: string): string {
  const base = import.meta.env.VITE_API_URL ?? ''
  return `${base}/api/public/court-photos/${photoId}`
}

interface PublicCourt {
  id: string
  name: string
  type: string
  pricePerSlot: number
  slotMinutes: number
  imageUrl?: string
  description?: string
  /** Fotos cadastradas na quadra — a primeira é a capa. */
  photos?: { id: string }[]
}

interface TenantInfo {
  name: string
}

interface AvailabilitySlot {
  startTime: string
  endTime: string
  available: boolean
  /** Valor cobrado (já com a promoção aplicada, quando houver). */
  price: number
  /** Valor cheio — exibido riscado quando o horário está em promoção. */
  basePrice: number
  /** Horário nobre configurado pela arena — recebe destaque dourado. */
  premium: boolean
  promo: boolean
  promoLabel?: string | null
  periodLabel?: string | null
}

type Step = 'courts' | 'date' | 'slots' | 'form' | 'success'


function brl(v: number): string {
  return `R$ ${Number(v).toFixed(2).replace('.', ',')}`
}

// A slot is "past" only when the chosen date is today (in the customer's local
// timezone) and its start time has already elapsed. Uses the browser clock so
// it's correct regardless of the server timezone.
function isSlotPast(dateStr: string, startTime: string): boolean {
  const now = new Date()
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  if (dateStr !== localToday) return false
  const [h, m] = startTime.split(':').map(Number)
  return h * 60 + m <= now.getHours() * 60 + now.getMinutes()
}

// Fixed full-viewport shell with its own internal scroll: prevents iOS/Android
// rubber-band bounce and sideways drag from revealing space beyond the page
// edges. All step content scrolls inside this frame instead of the body.
const PAGE_FRAME = 'fixed inset-0 overflow-y-auto overflow-x-hidden overscroll-none touch-pan-y'

export default function PublicBookingPage() {
  const { slug } = useParams<{ slug: string }>()

  // Lock body scroll while this page is mounted so the outer document never
  // scrolls/bounces — only the inner frame above does.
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

  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [networkError, setNetworkError] = useState(false)
  const [retryKey, setRetryKey] = useState(0)
  const [tenant, setTenant] = useState<TenantInfo | null>(null)
  const [courts, setCourts] = useState<PublicCourt[]>([])

  const [step, setStep] = useState<Step>('courts')
  const [selectedCourt, setSelectedCourt] = useState<PublicCourt | null>(null)
  const [selectedDate, setSelectedDate] = useState('')
  const dateInputRef = useRef<HTMLInputElement>(null)
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [selectedTimes, setSelectedTimes] = useState<string[]>([])

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [consentGiven, setConsentGiven] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formErrors, setFormErrors] = useState<{ name?: string; phone?: string; email?: string }>({})
  const [confirmedTimes, setConfirmedTimes] = useState<string[]>([])
  const [failedTimes, setFailedTimes] = useState<string[]>([])

  // Marketing: cupom digitado pelo cliente e promoções que valem na data.
  const [couponInput, setCouponInput] = useState('')
  const [coupon, setCoupon] = useState<PublicCouponResult | null>(null)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [couponChecking, setCouponChecking] = useState(false)
  const [promotions, setPromotions] = useState<PublicPromotion[]>([])

  useEffect(() => {
    if (!slug) return
    setLoading(true)
    setNotFound(false)
    setNetworkError(false)
    publicApi.get(`/public/booking/${slug}`)
      .then(res => {
        // If VITE_API_URL is not set the static server returns HTML (200) instead of JSON
        if (!res.data?.tenant) {
          setNetworkError(true)
          return
        }
        setTenant(res.data.tenant)
        setCourts(res.data.courts ?? [])
      })
      .catch((err) => {
        if (err?.response?.status === 404) {
          setNotFound(true)
        } else {
          setNetworkError(true)
        }
      })
      .finally(() => setLoading(false))
  }, [slug, retryKey])

  const loadSlots = useCallback(async () => {
    if (!selectedCourt || !selectedDate || !slug) return
    setSlotsLoading(true)
    try {
      const res = await publicApi.get(`/public/booking/${slug}/availability`, {
        params: { courtId: selectedCourt.id, date: selectedDate },
      })
      setSlots(res.data.slots ?? [])
    } catch {
      setSlots([])
      toast.error('Erro ao carregar horários')
    } finally {
      setSlotsLoading(false)
    }
  }, [selectedCourt, selectedDate, slug])

  useEffect(() => {
    if (step === 'slots' && selectedCourt && selectedDate) {
      loadSlots()
    }
  }, [step, loadSlots])

  function toggleTime(startTime: string) {
    setSelectedTimes((prev) =>
      prev.includes(startTime) ? prev.filter((t) => t !== startTime) : [...prev, startTime],
    )
  }

  const chosenSlots = slots.filter((s) => selectedTimes.includes(s.startTime))
  const totalPrice = chosenSlots.reduce((sum, s) => sum + Number(s.price || 0), 0)
  const couponDiscount = coupon ? Math.min(coupon.discountAmount, totalPrice) : 0
  const totalWithCoupon = Math.max(0, totalPrice - couponDiscount)

  // Promoções que valem na data escolhida — exibidas como aviso na página.
  useEffect(() => {
    if (!slug) return
    listPublicPromotions(slug, selectedDate || undefined)
      .then(setPromotions)
      .catch(() => setPromotions([]))
  }, [slug, selectedDate])

  // Mudou a seleção de horários: o cupom precisa ser revalidado contra o novo
  // total (valor mínimo/teto de desconto podem deixar de valer).
  useEffect(() => {
    setCoupon(null)
    setCouponError(null)
  }, [selectedTimes, selectedCourt, selectedDate])

  async function handleApplyCoupon() {
    const code = couponInput.trim().toUpperCase()
    if (!code || !slug) return
    setCouponChecking(true)
    setCouponError(null)
    try {
      const result = await validateCoupon(slug, code, totalPrice)
      setCoupon(result)
      toast.success(`Cupom ${result.code} aplicado`)
    } catch (err) {
      const reason = err as { response?: { data?: { message?: string } } }
      setCoupon(null)
      setCouponError(reason?.response?.data?.message ?? 'Cupom inválido')
    } finally {
      setCouponChecking(false)
    }
  }

  function clearCoupon() {
    setCoupon(null)
    setCouponError(null)
    setCouponInput('')
  }

  function validateForm(): boolean {
    const errors: { name?: string; phone?: string; email?: string } = {}
    const trimmedName = name.trim()
    if (!trimmedName) errors.name = 'Nome é obrigatório'
    else if (trimmedName.length > 100) errors.name = 'Nome deve ter no máximo 100 caracteres'

    const phoneDigits = phone.replace(/\D/g, '')
    if (!phoneDigits) errors.phone = 'Telefone é obrigatório'
    else if (phoneDigits.length < 10) errors.phone = 'Telefone incompleto — informe DDD + número'

    const trimmedEmail = email.trim()
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) errors.email = 'E-mail inválido'

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  async function handleSubmit() {
    if (!validateForm()) return
    if (chosenSlots.length === 0 || !selectedCourt || !slug) return
    setSubmitting(true)
    try {
      // Uma única chamada cobrindo todos os horários selecionados — o
      // backend valida/cria cada um e manda uma notificação consolidada.
      const { results, couponError: batchCouponError } = await createBookingBatchWithCoupon(
        slug,
        chosenSlots.map((slot, index) => ({
          courtId: selectedCourt.id,
          date: selectedDate,
          startTime: slot.startTime,
          endTime: slot.endTime,
          customerName: name.trim(),
          customerPhone: phone,
          customerEmail: email.trim() || undefined,
          totalPrice: slot.price,
          // O cupom vale para o lote inteiro — vai só no primeiro item.
          ...(index === 0 && coupon ? { couponCode: coupon.code } : {}),
        })),
      )
      // O cupom pode ter expirado/esgotado entre a conferência e o envio: a
      // reserva continua confirmada, mas pelo valor cheio.
      if (batchCouponError) toast.error(`Cupom não aplicado: ${batchCouponError}`)
      const confirmed = results.filter((r) => r.ok).map((r) => r.startTime)
      const failed = results.filter((r) => !r.ok).map((r) => r.startTime)
      setConfirmedTimes(confirmed)
      setFailedTimes(failed)
      if (confirmed.length === 0) {
        const firstFailed = results.find((r) => !r.ok)
        toast.error(firstFailed?.message || 'Não foi possível confirmar os horários. Tente novamente.')
        return
      }
      if (failed.length > 0) toast.error(`Horário(s) não reservado(s): ${failed.join(', ')}`)
      setStep('success')
    } catch (err) {
      const reason = err as { response?: { data?: { message?: string } } }
      toast.error(reason?.response?.data?.message || 'Erro ao confirmar agendamento')
    } finally {
      setSubmitting(false)
    }
  }

  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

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
        <button
          onClick={() => setRetryKey(k => k + 1)}
          className="mt-2 px-4 py-2 bg-orange-500 text-white rounded-xl text-sm font-medium hover:bg-orange-600 transition-colors"
        >
          Tentar novamente
        </button>
      </div>
    )
  }

  if (notFound || !tenant) {
    return (
      <div className={`${PAGE_FRAME} bg-gray-50 flex flex-col items-center justify-center gap-4 text-gray-500 px-6 text-center`}>
        <MapPin size={48} className="text-gray-300" />
        <p className="text-xl font-semibold">Página não encontrada</p>
        <p className="text-sm">Este link de agendamento não existe ou foi desativado.</p>
      </div>
    )
  }

  function resetAll() {
    setStep('courts'); setSelectedCourt(null); setSelectedDate(''); setSlots([])
    setSelectedTimes([]); setName(''); setPhone(''); setEmail(''); setFormErrors({})
    setConfirmedTimes([]); setFailedTimes([])
  }

  const steps: Step[] = ['courts', 'date', 'slots', 'form']
  const stepIndex = steps.indexOf(step)

  return (
    <div className={`${PAGE_FRAME} bg-gradient-to-b from-orange-50 via-gray-50 to-gray-50`}>
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-6 text-center text-white shadow-md">
        <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center mx-auto mb-2">
          <CalendarDays size={24} className="text-white" />
        </div>
        <h1 className="text-xl font-bold">{tenant.name}</h1>
        <p className="text-sm text-white/80">Agendamento online</p>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6">
        {/* Progress steps */}
        {step !== 'success' && (
          <div className="flex items-center justify-center gap-2 mb-6">
            {steps.map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  i < stepIndex ? 'bg-orange-500 text-white' : i === stepIndex ? 'bg-orange-500 text-white ring-4 ring-orange-200' : 'bg-gray-200 text-gray-400'
                }`}>
                  {i < stepIndex ? <Check size={14} /> : i + 1}
                </div>
                {i < steps.length - 1 && <div className={`w-6 h-0.5 ${i < stepIndex ? 'bg-orange-500' : 'bg-gray-200'}`} />}
              </div>
            ))}
          </div>
        )}

        {/* Step: Choose court */}
        {step === 'courts' && (
          <div className="flex flex-col gap-4">
            <PromotionsBanner promotions={promotions} />
            <h2 className="text-lg font-bold text-gray-800">Escolha a quadra</h2>
            {courts.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-10">Nenhuma quadra disponível no momento.</p>
            ) : (
              courts.map((court) => (
                <button
                  key={court.id}
                  type="button"
                  onClick={() => { setSelectedCourt(court); setStep('date') }}
                  className="bg-white rounded-2xl border border-gray-200 p-4 text-left hover:border-orange-400 hover:shadow-lg transition-all active:scale-[0.99]"
                >
                  <CourtPhotos court={court} />
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-gray-900">{court.name}</p>
                      <p className="text-sm text-gray-500">{court.type}</p>
                    </div>
                    {Number(court.pricePerSlot) > 0 && (
                      <span className="shrink-0 bg-orange-50 text-orange-600 text-sm font-bold px-2.5 py-1 rounded-full">
                        {brl(Number(court.pricePerSlot))}
                      </span>
                    )}
                  </div>
                  {court.description && <p className="text-xs text-gray-400 mt-2">{court.description}</p>}
                </button>
              ))
            )}
          </div>
        )}

        {/* Step: Choose date */}
        {step === 'date' && selectedCourt && (
          <div className="flex flex-col gap-4">
            <BackButton onClick={() => setStep('courts')} />
            <SummaryChip label="Quadra" value={selectedCourt.name} />
            <h2 className="text-lg font-bold text-gray-800">Escolha a data</h2>
            {/*
              O <input type="date"> nativo renderiza de forma inconsistente entre
              navegadores (no WebView do WhatsApp/iOS ele aparece em branco, sem
              placeholder nem ícone visível). Por isso ele fica invisível — quem o
              usuário vê é o cartão abaixo, que sempre mostra o mesmo ícone + texto.
              O toque no cartão dispara showPicker() explicitamente, porque em vários
              navegadores/webviews mobile um input invisível (opacity-0) não abre o
              calendário nativo de forma confiável apenas recebendo o clique.
            */}
            <label
              className="relative block"
              onClick={() => {
                const input = dateInputRef.current
                if (!input) return
                if (typeof input.showPicker === 'function') {
                  try { input.showPicker() } catch { /* ignore — falls back to native tap behavior */ }
                }
              }}
            >
              <input
                ref={dateInputRef}
                type="date"
                min={today}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Escolher data do agendamento"
                className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
              <div
                className={`flex w-full items-center gap-3 rounded-xl border-2 px-4 py-4 transition-colors peer-focus:border-orange-400 peer-focus:ring-2 peer-focus:ring-orange-200 ${
                  selectedDate ? 'border-orange-300 bg-orange-50' : 'border-gray-200 bg-white'
                }`}
              >
                <CalendarDays size={22} className={`shrink-0 ${selectedDate ? 'text-orange-500' : 'text-gray-400'}`} />
                <span className={`truncate text-base font-medium ${selectedDate ? 'text-gray-900' : 'text-gray-400'}`}>
                  {selectedDate
                    ? new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })
                    : 'Toque para escolher a data'}
                </span>
              </div>
            </label>
            {selectedDate && (
              <div className="flex items-center gap-2 text-sm text-gray-700 bg-orange-50 border border-orange-100 rounded-lg px-3 py-2">
                <CheckCircle size={16} className="text-orange-500 shrink-0" />
                <span>Data escolhida: <strong className="capitalize">{new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}</strong></span>
              </div>
            )}
            <Button
              size="lg"
              onClick={() => { if (selectedDate) { setSelectedTimes([]); setStep('slots') } }}
              disabled={!selectedDate}
              className="w-full rounded-2xl shadow-lg shadow-orange-500/30 active:scale-[0.98] transition-transform"
            >
              <Clock size={18} />
              Ver horários disponíveis
            </Button>
          </div>
        )}

        {/* Step: Choose slots (multi) */}
        {step === 'slots' && selectedCourt && selectedDate && (
          <div className="flex flex-col gap-4 pb-24">
            <BackButton onClick={() => { setSelectedTimes([]); setStep('date') }} />

            <div className="bg-white rounded-2xl border border-gray-200 p-4 flex justify-between">
              <div>
                <p className="text-xs font-medium text-gray-400 uppercase">Quadra</p>
                <p className="font-semibold text-gray-900">{selectedCourt.name}</p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-gray-400 uppercase">Data</p>
                <p className="font-semibold text-gray-900">
                  {new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-800">Horários</h2>
              <span className="text-xs text-gray-400">Selecione um ou mais</span>
            </div>

            {slots.some((s) => s.premium) && (
              <p className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <Crown size={13} className="text-amber-500 shrink-0" />
                Horários com borda dourada são <strong>horários nobres</strong>.
              </p>
            )}

            {slotsLoading ? (
              <div className="flex justify-center py-8"><Spinner size="lg" className="text-orange-500" /></div>
            ) : slots.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-8">Nenhum horário disponível para esta data.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {slots.map((slot, i) => {
                  const isSelected = selectedTimes.includes(slot.startTime)
                  const isPast = isSlotPast(selectedDate, slot.startTime)
                  const disabled = !slot.available || isPast
                  // Horário nobre: borda dourada (mantida mesmo quando o
                  // horário já está selecionado, para o cliente continuar
                  // enxergando que aquele horário é premium).
                  const premiumStyle = slot.premium && !disabled
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={disabled}
                      onClick={() => !disabled && toggleTime(slot.startTime)}
                      title={slot.premium ? `${slot.periodLabel ?? 'Horário nobre'}` : undefined}
                      className={`relative p-2.5 rounded-xl text-center transition-all ${
                        premiumStyle ? 'border-2 shadow-sm' : 'border'
                      } ${
                        disabled
                          ? 'bg-gray-50 border-gray-100 text-gray-300 cursor-not-allowed'
                          : isSelected
                          ? premiumStyle
                            ? 'bg-orange-500 border-amber-400 text-white shadow-md'
                            : 'bg-orange-500 border-orange-500 text-white shadow-md'
                          : premiumStyle
                          ? 'bg-amber-50 border-amber-400 text-amber-900 hover:border-amber-500'
                          : 'bg-white border-gray-200 text-gray-700 hover:border-orange-400'
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
                          <Check size={12} className="text-white" />
                        </span>
                      )}
                      {premiumStyle && (
                        <span className={`flex items-center justify-center gap-0.5 text-[9px] font-bold uppercase tracking-wide ${isSelected ? 'text-amber-100' : 'text-amber-600'}`}>
                          <Crown size={9} /> Premium
                        </span>
                      )}
                      <span className="flex items-center justify-center gap-1 text-[11px] sm:text-sm font-semibold whitespace-nowrap">
                        <Clock size={11} className="hidden sm:inline shrink-0" /> {slot.startTime} - {slot.endTime}
                      </span>
                      {Number(slot.price) > 0 && !isPast && (
                        <span className="block text-[11px] font-medium leading-tight">
                          {slot.promo && (
                            <span className={`block line-through ${isSelected ? 'text-white/70' : 'text-gray-400'}`}>
                              {brl(Number(slot.basePrice))}
                            </span>
                          )}
                          <span className={isSelected ? 'text-white/90' : slot.promo ? 'text-green-600' : 'text-orange-600'}>
                            {brl(Number(slot.price))}
                          </span>
                        </span>
                      )}
                      {slot.promo && !isPast && slot.available && (
                        <span className={`block text-[9px] font-semibold uppercase ${isSelected ? 'text-white/80' : 'text-green-600'}`}>
                          {slot.promoLabel ?? 'Promoção'}
                        </span>
                      )}
                      {isPast
                        ? <span className="block text-[10px]">Encerrado</span>
                        : !slot.available && <span className="block text-[10px]">Ocupado</span>}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Sticky summary bar */}
            {selectedTimes.length > 0 && (
              <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-2xl px-4 py-3">
                <div className="max-w-lg mx-auto flex items-center gap-3">
                  <div className="flex-1">
                    <p className="text-xs text-gray-500">{selectedTimes.length} horário(s) · {brl(totalPrice)}</p>
                    <p className="text-sm font-semibold text-gray-900">Total selecionado</p>
                  </div>
                  <Button
                    size="lg"
                    onClick={() => setStep('form')}
                    className="rounded-2xl shadow-lg shadow-orange-500/30 active:scale-[0.98] transition-transform"
                  >
                    Continuar
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step: Form */}
        {step === 'form' && selectedCourt && chosenSlots.length > 0 && (
          <div className="flex flex-col gap-4">
            <BackButton onClick={() => setStep('slots')} />

            <div className="bg-white rounded-2xl border border-gray-200 p-4">
              <p className="text-sm font-semibold text-gray-700 mb-3">Resumo do agendamento</p>
              <div className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-500">Quadra</span><span className="font-medium text-gray-900">{selectedCourt.name}</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Data</span><span className="font-medium text-gray-900">{new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR')}</span></div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 shrink-0">Horários</span>
                  <span className="font-medium text-gray-900 text-right">
                    {chosenSlots.map((s) => (
                      <span key={s.startTime} className="inline-flex items-center gap-0.5 ml-1 whitespace-nowrap">
                        {s.premium && <Crown size={11} className="text-amber-500" />}
                        {s.startTime} - {s.endTime}
                      </span>
                    ))}
                  </span>
                </div>
                {chosenSlots.some((s) => s.promo) && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Economia</span>
                    <span className="font-medium text-green-600">
                      {brl(chosenSlots.reduce((sum, s) => sum + (s.promo ? Number(s.basePrice) - Number(s.price) : 0), 0))}
                    </span>
                  </div>
                )}
                {coupon && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Cupom {coupon.code} ({coupon.discountPercent}%)</span>
                    <span className="font-medium text-green-600">− {brl(couponDiscount)}</span>
                  </div>
                )}
                {totalPrice > 0 && (
                  <div className="flex justify-between border-t border-gray-100 pt-2 mt-1">
                    <span className="text-gray-500">Total</span>
                    <span className="font-bold text-orange-600">
                      {coupon && couponDiscount > 0 && (
                        <span className="mr-2 text-sm font-medium text-gray-400 line-through">{brl(totalPrice)}</span>
                      )}
                      {brl(totalWithCoupon)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Cupom de desconto */}
            {totalPrice > 0 && (
              <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col gap-2">
                <p className="text-sm font-semibold text-gray-700">Tem um cupom de desconto?</p>
                {coupon ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-3 py-2">
                    <div className="min-w-0">
                      <p className="font-mono font-bold tracking-wide text-green-700">{coupon.code}</p>
                      <p className="text-xs text-green-600">
                        {coupon.discountPercent}% de desconto · você economiza {brl(couponDiscount)}
                      </p>
                    </div>
                    <button type="button" onClick={clearCoupon} className="text-xs font-semibold text-gray-500 hover:text-red-500">
                      Remover
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <input
                        value={couponInput}
                        onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponError(null) }}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleApplyCoupon() } }}
                        placeholder="CUPOM"
                        className="flex-1 rounded-xl border border-gray-200 px-3 py-2.5 text-base font-mono font-bold uppercase tracking-widest text-gray-900 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-gray-400 focus:border-orange-400 focus:outline-none"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={handleApplyCoupon}
                        loading={couponChecking}
                        disabled={!couponInput.trim()}
                      >
                        Aplicar
                      </Button>
                    </div>
                    {couponError && <p className="text-xs text-red-500">{couponError}</p>}
                  </>
                )}
              </div>
            )}

            <h2 className="text-lg font-bold text-gray-800">Seus dados</h2>
            <div className="flex flex-col gap-3">
              <Input
                label="Nome completo *"
                value={name}
                onChange={(e) => { setName(e.target.value); setFormErrors((prev) => ({ ...prev, name: undefined })) }}
                placeholder="Seu nome"
                error={formErrors.name}
                maxLength={100}
              />
              <Input
                label="Telefone *"
                value={phone}
                onChange={(e) => { setPhone(formatPhone(e.target.value)); setFormErrors((prev) => ({ ...prev, phone: undefined })) }}
                placeholder="(11) 99999-9999"
                inputMode="tel"
                error={formErrors.phone}
              />
              <Input
                label="E-mail (opcional)"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setFormErrors((prev) => ({ ...prev, email: undefined })) }}
                placeholder="seu@email.com"
                type="email"
                error={formErrors.email}
              />
            </div>

            {/* Consentimento LGPD */}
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
                e autorizo o uso dos meus dados para finalizar este agendamento, conforme a LGPD (Lei nº 13.709/2018).
              </span>
            </label>

            <Button
              size="lg"
              onClick={handleSubmit}
              loading={submitting}
              disabled={!name.trim() || !phone.trim() || !consentGiven}
              className="w-full rounded-2xl shadow-lg shadow-orange-500/30 active:scale-[0.98] transition-transform"
            >
              <CheckCircle size={18} />
              Confirmar {chosenSlots.length > 1 ? `${chosenSlots.length} horários` : 'agendamento'}
              {totalPrice > 0 ? ` · ${brl(totalPrice)}` : ''}
            </Button>
          </div>
        )}

        {/* Step: Success */}
        {step === 'success' && (
          <div className="flex flex-col items-center gap-6 py-10 text-center">
            <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center">
              <CheckCircle size={40} className="text-green-500" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">
                {confirmedTimes.length > 1 ? `${confirmedTimes.length} agendamentos confirmados!` : 'Agendamento confirmado!'}
              </h2>
              <p className="text-gray-500 text-sm">
                Seu horário foi reservado com sucesso. Em breve entraremos em contato para confirmar.
              </p>
            </div>
            {selectedCourt && (
              <div className="bg-white rounded-2xl border border-gray-200 p-4 w-full text-left">
                <div className="flex flex-col gap-2 text-sm">
                  <div className="flex justify-between"><span className="text-gray-500">Quadra</span><span className="font-medium text-gray-900">{selectedCourt.name}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">Data</span><span className="font-medium text-gray-900">{new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR')}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-gray-500 shrink-0">Horários confirmados</span><span className="font-medium text-gray-900 text-right">{confirmedTimes.join(', ')}</span></div>
                  {failedTimes.length > 0 && (
                    <div className="flex justify-between gap-3"><span className="text-red-500 shrink-0">Não confirmados</span><span className="font-medium text-red-600 text-right">{failedTimes.join(', ')}</span></div>
                  )}
                  <div className="flex justify-between"><span className="text-gray-500">Nome</span><span className="font-medium text-gray-900">{name}</span></div>
                </div>
              </div>
            )}
            <button type="button" onClick={resetAll} className="text-sm text-orange-600 hover:text-orange-700 font-medium">
              Fazer outro agendamento
            </button>
          </div>
        )}
      </div>

      {/* Footer LGPD */}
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

// Promoções que valem na data — o que o cliente ganha, em uma linha cada.
function PromotionsBanner({ promotions }: { promotions: PublicPromotion[] }) {
  if (promotions.length === 0) return null

  const benefit = (p: PublicPromotion) => {
    if (p.type === 'DISCOUNT') return `${p.discountPercent}% de desconto`
    if (p.type === 'BUNDLE') return `Combo por ${brl(Number(p.bundlePrice ?? 0))}`
    return `Compre ${p.buyQuantity} leve ${p.getQuantity}`
  }

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-sm font-bold text-amber-800">
        <Tag size={14} /> Promoções de hoje
      </p>
      {promotions.map((p) => (
        <div key={p.id} className="text-sm text-amber-900">
          <span className="font-semibold">{p.name}</span> — {benefit(p)}
          {p.startTime && p.endTime && <span className="text-amber-700"> · {p.startTime} às {p.endTime}</span>}
          {p.items.length > 0 && (
            <span className="block text-xs text-amber-700">
              {p.items.map((i) => i.name).filter(Boolean).join(', ')}
            </span>
          )}
          {p.description && <span className="block text-xs text-amber-700">{p.description}</span>}
        </div>
      ))}
    </div>
  )
}

// Fotos da quadra: capa grande + miniaturas das demais. Cai no imageUrl antigo
// quando a arena ainda não subiu nenhuma foto.
function CourtPhotos({ court }: { court: PublicCourt }) {
  const photos = court.photos ?? []

  if (photos.length === 0) {
    if (!court.imageUrl) return null
    return <img src={court.imageUrl} alt={court.name} className="w-full h-36 object-cover rounded-xl mb-3 bg-gray-50" />
  }

  return (
    <div className="mb-3 flex flex-col gap-1.5">
      <img
        src={publicCourtPhotoUrl(photos[0].id)}
        alt={court.name}
        loading="lazy"
        className="w-full h-40 object-cover rounded-xl bg-gray-50"
      />
      {photos.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto">
          {photos.slice(1).map((photo) => (
            <img
              key={photo.id}
              src={publicCourtPhotoUrl(photo.id)}
              alt={`${court.name} — foto`}
              loading="lazy"
              className="h-14 w-20 shrink-0 object-cover rounded-lg bg-gray-50"
            />
          ))}
        </div>
      )}
    </div>
  )
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 self-start rounded-full border border-gray-200 bg-white pl-2 pr-3.5 py-2 text-sm font-semibold text-gray-600 shadow-sm transition-all hover:border-orange-300 hover:text-orange-600 hover:shadow active:scale-95"
    >
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gray-100 text-gray-500">
        <ChevronLeft size={14} />
      </span>
      Voltar
    </button>
  )
}

function SummaryChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4">
      <p className="text-xs font-medium text-gray-400 uppercase mb-0.5">{label}</p>
      <p className="font-semibold text-gray-900">{value}</p>
    </div>
  )
}
