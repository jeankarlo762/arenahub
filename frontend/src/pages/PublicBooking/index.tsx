import { useState, useEffect, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { MapPin, ChevronLeft, ChevronRight, CalendarDays, CheckCircle, Check, Flame, Tag } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import toast, { Toaster } from 'react-hot-toast'
import { formatPhone, formatDuration } from '../../utils/format'
import { isSlotPast, timesOverlap } from '../../utils/date'
import { groupSlotsByShift, effectivePriceOf } from '../../utils/shifts'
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
  slotInterval?: number | null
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
  /** Turno (Manhã/Tarde/Noite) em que este horário cai, se algum estiver
   *  configurado e ativo — agrupa a grade e habilita a promoção do turno
   *  quando 2+ horários dele forem selecionados juntos. */
  shiftKey?: 'MANHA' | 'TARDE' | 'NOITE' | null
  shiftPromoPrice?: number | null
  shiftPromoLabel?: string | null
}

// Faixa de horário ativa cujo preço fechado só vale quando o cliente
// seleciona o intervalo INTEIRO dela de uma vez (ver time-period.service.ts,
// resolveBookingPricing) — não aparece nos cards individuais, só é usado pra
// mostrar/cobrar o valor certo quando a seleção bater exatamente com ela.
interface PublicPackage {
  id: string
  startTime: string
  endTime: string
  label: string | null
  premium: boolean
  price: number
  available: boolean
}

type Step = 'booking' | 'form' | 'success'

const WEEKDAY_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']

function brl(v: number): string {
  return `R$ ${Number(v).toFixed(2).replace('.', ',')}`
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

  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [networkError, setNetworkError] = useState(false)
  const [retryKey, setRetryKey] = useState(0)
  const [tenant, setTenant] = useState<TenantInfo | null>(null)
  const [courts, setCourts] = useState<PublicCourt[]>([])

  const [step, setStep] = useState<Step>('booking')
  const [selectedCourt, setSelectedCourt] = useState<PublicCourt | null>(null)
  const [selectedDate, setSelectedDate] = useState('')
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [packages, setPackages] = useState<PublicPackage[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [selectedTimes, setSelectedTimes] = useState<string[]>([])
  // Individual: cada horário com seu próprio preço. Faixa promocional: um
  // pacote fechado (intervalo inteiro + preço fixo). Um exclui o outro.
  const [mode, setMode] = useState<'package' | 'individual'>('individual')
  const [selectedPackageIds, setSelectedPackageIds] = useState<string[]>([])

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

  // Seleciona a primeira quadra automaticamente assim que a lista carrega —
  // o cliente já cai direto na tela de horários, podendo trocar de quadra
  // pelas abas sem precisar de uma etapa própria de escolha.
  useEffect(() => {
    if (!selectedCourt && courts.length > 0) {
      setSelectedCourt(courts[0])
      setSelectedDate(today)
    }
  }, [courts]) // eslint-disable-line react-hooks/exhaustive-deps

  function switchCourt(court: PublicCourt) {
    if (court.id === selectedCourt?.id) return
    setSelectedCourt(court)
    setSelectedTimes([])
  }

  const loadSlots = useCallback(async () => {
    if (!selectedCourt || !selectedDate || !slug) return
    setSlotsLoading(true)
    try {
      const res = await publicApi.get(`/public/booking/${slug}/availability`, {
        params: { courtId: selectedCourt.id, date: selectedDate },
      })
      const loadedPackages: PublicPackage[] = res.data.packages ?? []
      setSlots(res.data.slots ?? [])
      setPackages(loadedPackages)
      // Faixa promocional é a aba padrão quando a quadra/data tem alguma —
      // senão cai em Individual, que sempre tem conteúdo.
      setMode(loadedPackages.some((p) => p.available) ? 'package' : 'individual')
      setSelectedTimes([])
      setSelectedPackageIds([])
    } catch {
      setSlots([])
      setPackages([])
      toast.error('Erro ao carregar horários')
    } finally {
      setSlotsLoading(false)
    }
  }, [selectedCourt, selectedDate, slug])

  useEffect(() => {
    if (step === 'booking' && selectedCourt && selectedDate) {
      loadSlots()
    }
  }, [step, loadSlots])

  function toggleTime(startTime: string) {
    setSelectedTimes((prev) =>
      prev.includes(startTime) ? prev.filter((t) => t !== startTime) : [...prev, startTime],
    )
  }

  function togglePackage(id: string) {
    setSelectedPackageIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    )
  }

  function switchMode(next: 'package' | 'individual') {
    if (next === mode) return
    setMode(next)
    setSelectedTimes([])
    setSelectedPackageIds([])
  }

  // Horários cujo início já passou não fazem sentido pro cliente escolher —
  // somem da lista em vez de aparecer desabilitados como "Encerrado".
  const visibleSlots = slots.filter((s) => !isSlotPast(selectedDate, s.startTime))
  const chosenSlots = visibleSlots.filter((s) => selectedTimes.includes(s.startTime))
  const chosenPackages = packages.filter((p) => selectedPackageIds.includes(p.id))

  // Forma comum pra exibir a seleção independente da aba ativa (Individual
  // ou Faixa promocional) — cada uma alimenta os mesmos campos.
  const selectionItems = mode === 'package'
    ? chosenPackages.map((p) => ({
        startTime: p.startTime, endTime: p.endTime, price: p.price, basePrice: p.price,
        premium: p.premium, promo: false, promoLabel: null as string | null, label: p.label,
      }))
    : chosenSlots.map((s) => {
        // Promoção do turno (Manhã/Tarde/Noite): prevalece quando a seleção
        // atual reúne 2+ horários dele — o backend recalcula e cobra o mesmo
        // valor na criação (ver resolveBookingPricing/shiftCountOverride).
        const price = effectivePriceOf(s, chosenSlots)
        const shiftPromo = price < Number(s.price || 0)
        return {
          startTime: s.startTime, endTime: s.endTime, price, basePrice: Number(s.basePrice || 0),
          premium: s.premium, promo: s.promo || shiftPromo, promoLabel: shiftPromo ? (s.shiftPromoLabel ?? null) : (s.promoLabel ?? null), label: s.periodLabel ?? null,
        }
      })

  const totalPrice = selectionItems.reduce((sum, s) => sum + s.price, 0)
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
  }, [selectedTimes, selectedPackageIds, selectedCourt, selectedDate])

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
    if (selectionItems.length === 0 || !selectedCourt || !slug) return
    setSubmitting(true)
    try {
      // Uma única chamada cobrindo todos os horários/pacotes selecionados —
      // o backend valida/cria cada um e manda uma notificação consolidada.
      const { results, couponError: batchCouponError } = await createBookingBatchWithCoupon(
        slug,
        selectionItems.map((item, index) => ({
          courtId: selectedCourt.id,
          date: selectedDate,
          startTime: item.startTime,
          endTime: item.endTime,
          customerName: name.trim(),
          customerPhone: phone,
          customerEmail: email.trim() || undefined,
          totalPrice: item.price,
          // O cupom vale para o lote inteiro — vai só no primeiro item.
          ...(index === 0 && coupon ? { couponCode: coupon.code } : {}),
        })),
      )
      // O cupom pode ter expirado/esgotado entre a conferência e o envio: a
      // reserva continua confirmada, mas pelo valor cheio.
      if (batchCouponError) toast.error(`Cupom não aplicado: ${batchCouponError}`)
      // Mostra o intervalo completo (não só o início) — o cliente reservou o
      // serviço inteiro (ex.: 1h), não só o horário em que ele começa.
      const confirmed = results.filter((r) => r.ok).map((r) => `${r.startTime} às ${r.endTime}`)
      const failed = results.filter((r) => !r.ok).map((r) => `${r.startTime} às ${r.endTime}`)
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

  // Mantém a quadra e a data escolhidas (não volta pra hoje) — assim o
  // horário que acabou de ser reservado aparece corretamente ocupado na
  // lista, em vez de "sumir" porque a tela pulou pra outro dia sem avisar.
  // A troca de `step` já dispara o reload dos horários (ver efeito acima).
  function resetAll() {
    setStep('booking'); setSlots([])
    setSelectedTimes([]); setName(''); setPhone(''); setEmail(''); setFormErrors({})
    setConfirmedTimes([]); setFailedTimes([])
  }

  const steps: Step[] = ['booking', 'form']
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

        {step === 'booking' && courts.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-10">Nenhuma quadra disponível no momento.</p>
        )}

        {/* Step: Choose court + date + slots (multi) */}
        {step === 'booking' && selectedCourt && selectedDate && (
          <div className="flex flex-col gap-4 pb-28">
            {courts.length > 1 && <CourtSwitcher courts={courts} selectedId={selectedCourt.id} onSelect={switchCourt} />}

            <div>
              <h2 className="text-xl font-bold text-gray-900 leading-tight">{selectedCourt.name}</h2>
              {selectedCourt.type && <p className="text-sm text-gray-500">{selectedCourt.type}</p>}
            </div>

            <CourtPhotoCarousel court={selectedCourt} />

            <DateStrip
              value={selectedDate}
              minDate={today}
              onChange={(d) => { setSelectedDate(d); setSelectedTimes([]) }}
            />

            <PromotionsBanner promotions={promotions} />

            {visibleSlots.some((s) => s.premium) && (
              <p className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <Flame size={13} className="text-amber-500 shrink-0" />
                Horários com destaque dourado são <strong>horários mais desejados</strong>.
              </p>
            )}

            {/* Se os horários são mostrados mais frequentemente do que a duração da
                reserva (ex.: de 30 em 30 min, ocupando 1h cada), avisa uma vez em
                vez de repetir o intervalo completo em cada linha da lista. */}
            {selectedCourt.slotInterval != null && selectedCourt.slotInterval < selectedCourt.slotMinutes && (
              <p className="text-xs text-gray-400 text-center">
                Cada horário reserva {formatDuration(selectedCourt.slotMinutes)} de uso.
              </p>
            )}

            {/* Horário: faixa promocional (pacote fechado) ou individual (cada
                horário com seu próprio preço) — um exclui o outro na seleção. */}
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500 shrink-0">Horário:</span>
              <div className="flex-1 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => switchMode('package')}
                  className={`rounded-full py-2 text-sm font-semibold transition-colors ${
                    mode === 'package' ? 'bg-red-600 text-white' : 'bg-white border border-gray-200 text-gray-500'
                  }`}
                >
                  Faixa promocional
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('individual')}
                  className={`rounded-full py-2 text-sm font-semibold transition-colors ${
                    mode === 'individual' ? 'bg-red-600 text-white' : 'bg-white border border-gray-200 text-gray-500'
                  }`}
                >
                  Individual
                </button>
              </div>
            </div>

            {mode === 'package' && (
              slotsLoading ? (
                <div className="flex justify-center py-8"><Spinner size="lg" className="text-orange-500" /></div>
              ) : packages.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">Nenhuma faixa promocional disponível para esta quadra.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {packages.map((pkg) => {
                    const isSelected = selectedPackageIds.includes(pkg.id)
                    const disabled = !pkg.available
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => !disabled && togglePackage(pkg.id)}
                        className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all ${
                          disabled
                            ? 'bg-gray-50 border-gray-100 cursor-not-allowed'
                            : isSelected
                            ? 'bg-orange-50 border-orange-400 shadow-sm'
                            : 'bg-white border-gray-200 hover:border-orange-300'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${
                            isSelected ? 'bg-green-500' : 'border-2 border-gray-300'
                          }`}>
                            {isSelected && <Check size={13} className="text-white" />}
                          </span>
                          <div className="min-w-0">
                            <p className={`font-semibold text-sm ${disabled ? 'text-gray-300' : 'text-gray-900'}`}>
                              {pkg.label ?? `${pkg.startTime} - ${pkg.endTime}`}
                            </p>
                            <span className={`text-[11px] ${disabled ? 'text-gray-300' : 'text-gray-400'}`}>
                              {pkg.startTime} às {pkg.endTime}
                            </span>
                            {pkg.premium && !disabled && (
                              <span className="inline-flex items-center gap-0.5 ml-2 text-[10px] font-bold uppercase text-amber-600">
                                <Flame size={9} /> Mais desejado
                              </span>
                            )}
                            {disabled && <span className="block text-[11px] text-gray-300">Indisponível</span>}
                          </div>
                        </div>
                        {Number(pkg.price) > 0 && (
                          <p className={`font-bold text-sm shrink-0 ${disabled ? 'text-gray-300' : 'text-gray-900'}`}>
                            {brl(Number(pkg.price))}
                          </p>
                        )}
                      </button>
                    )
                  })}
                </div>
              )
            )}

            {mode === 'individual' && (
            slotsLoading ? (
              <div className="flex justify-center py-8"><Spinner size="lg" className="text-orange-500" /></div>
            ) : visibleSlots.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-8">Nenhum horário disponível para esta data.</p>
            ) : (
              <div className="flex flex-col">
                {groupSlotsByShift(visibleSlots).map((group) => (
                <div key={group.key}>
                  {(group.key !== 'OUTROS' || visibleSlots.some((s) => s.shiftKey)) && (
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mt-3 mb-1.5 first:mt-0">{group.label}</p>
                  )}
                {group.slots.map((slot) => {
                  const isSelected = selectedTimes.includes(slot.startTime)
                  // Um horário já escolhido cobre sua duração inteira (ex.: 10:00
                  // escolhido cobre até 11:00) — qualquer outro horário que caia
                  // dentro dessa janela fica bloqueado pra seleção, mesmo que o
                  // servidor ainda não tenha essa reserva confirmada.
                  const coveringSlot = !isSelected
                    ? chosenSlots.find((s) => timesOverlap(slot.startTime, slot.endTime, s.startTime, s.endTime))
                    : undefined
                  const coveredBySelection = !!coveringSlot
                  const disabled = !slot.available || coveredBySelection
                  const premiumStyle = slot.premium && !disabled
                  const displayPrice = isSelected ? effectivePriceOf(slot, chosenSlots) : Number(slot.price)
                  const showsShiftPromo = isSelected && displayPrice < Number(slot.price)
                  return (
                    // Card "recolhe" (altura/opacidade/escala a zero) quando um
                    // horário selecionado o cobre — dá a impressão de ele
                    // deslizar pra trás do card selecionado, que "engoliu" essa
                    // janela de tempo.
                    <div
                      key={slot.startTime}
                      className={`transition-all duration-300 ease-in-out ${
                        coveredBySelection
                          ? 'overflow-hidden max-h-0 opacity-0 scale-95 -translate-y-2'
                          : 'max-h-28 opacity-100 scale-100 translate-y-0 mb-2'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => !disabled && toggleTime(slot.startTime)}
                        title={
                          coveringSlot
                            ? `Já coberto pelo horário selecionado (${coveringSlot.startTime} às ${coveringSlot.endTime})`
                            : slot.premium ? `${slot.periodLabel ?? 'Horário mais desejado'}` : undefined
                        }
                        className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all duration-300 ${
                          !slot.available
                            ? 'bg-gray-50 border-gray-100 cursor-not-allowed'
                            : coveredBySelection
                            ? 'bg-orange-50/60 border-orange-200 cursor-not-allowed opacity-70'
                            : isSelected
                            ? 'bg-orange-50 border-orange-400 shadow-sm'
                            : premiumStyle
                            ? 'bg-amber-50 border-amber-300 hover:border-amber-400'
                            : 'bg-white border-gray-200 hover:border-orange-300'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${
                            isSelected ? 'bg-green-500' : coveredBySelection ? 'border-2 border-orange-300' : 'border-2 border-gray-300'
                          }`}>
                            {isSelected && <Check size={13} className="text-white" />}
                          </span>
                          <div className="min-w-0">
                            <p className={`font-semibold text-sm whitespace-nowrap transition-all duration-300 ${
                              !slot.available ? 'text-gray-300' : coveredBySelection ? 'text-orange-400' : 'text-gray-900'
                            }`}>
                              {isSelected ? `${slot.startTime} - ${slot.endTime}` : slot.startTime}
                            </p>
                            {premiumStyle && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase text-amber-600">
                                <Flame size={9} /> Mais desejado
                              </span>
                            )}
                            {!slot.available && <span className="text-[11px] text-gray-300">Ocupado</span>}
                            {slot.available && coveringSlot && (
                              <span className="text-[11px] text-orange-500 font-medium">
                                {coveringSlot.startTime} às {coveringSlot.endTime} · horário selecionado
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          {(slot.promo || showsShiftPromo) && slot.available && (
                            <span className="inline-flex items-center gap-1 mb-0.5 text-[10px] font-bold uppercase text-white bg-green-500 px-1.5 py-0.5 rounded-full">
                              <Tag size={9} /> {(showsShiftPromo ? slot.shiftPromoLabel : slot.promoLabel) ?? 'Promoção'}
                            </span>
                          )}
                          {displayPrice > 0 && (
                            <div>
                              {(slot.promo || showsShiftPromo) && (
                                <p className="text-[11px] text-gray-400 line-through">{brl(Number(slot.basePrice ?? slot.price))}</p>
                              )}
                              <p className={`font-bold text-sm ${slot.promo || showsShiftPromo ? 'text-green-600' : 'text-gray-900'}`}>
                                {brl(displayPrice)}
                              </p>
                            </div>
                          )}
                        </div>
                      </button>
                    </div>
                  )
                })}
                </div>
                ))}
              </div>
            ))}

            {/* Sticky summary bar */}
            {selectionItems.length > 0 && (
              <div className="fixed bottom-0 left-0 right-0 px-4 pb-4 pt-3 bg-gradient-to-t from-white via-white/95 to-transparent">
                <button
                  type="button"
                  onClick={() => setStep('form')}
                  className="max-w-lg mx-auto w-full flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 px-5 py-4 text-white shadow-lg shadow-orange-500/30 active:scale-[0.98] transition-transform"
                >
                  <div className="text-left min-w-0">
                    <p className="text-sm font-bold truncate">
                      {selectionItems.length === 1
                        ? `${selectionItems[0].startTime} às ${selectionItems[0].endTime}`
                        : [...selectionItems].sort((a, b) => a.startTime.localeCompare(b.startTime)).map((s) => s.startTime).join(', ')}
                    </p>
                    <p className="text-xs text-white/80">
                      {mode === 'package' && selectionItems.length === 1
                        ? `${selectionItems[0].label ?? 'Pacote fechado'} · `
                        : (selectionItems.length > 1 ? `${selectionItems.length} horários · ` : '')}
                      {brl(totalPrice)}
                    </p>
                  </div>
                  <span className="flex items-center gap-1 font-semibold text-sm shrink-0">
                    Continuar <ChevronRight size={16} />
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Step: Form */}
        {step === 'form' && selectedCourt && selectionItems.length > 0 && (
          <div className="flex flex-col gap-4">
            <BackButton onClick={() => setStep('booking')} />

            <div className="bg-white rounded-2xl border border-gray-200 p-4">
              <p className="text-sm font-semibold text-gray-700 mb-3">Resumo do agendamento</p>
              <div className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-500">Quadra</span><span className="font-medium text-gray-900">{selectedCourt.name}</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Data</span><span className="font-medium text-gray-900">{new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR')}</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Duração por horário</span><span className="font-medium text-gray-900">{formatDuration(selectedCourt.slotMinutes)}</span></div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 shrink-0">Horários (início às término)</span>
                  <span className="font-medium text-gray-900 text-right">
                    {selectionItems.map((s) => (
                      <span key={s.startTime} className="inline-flex items-center gap-0.5 ml-1 whitespace-nowrap">
                        {s.premium && <Flame size={11} className="text-amber-500" />}
                        {s.startTime} às {s.endTime}
                      </span>
                    ))}
                  </span>
                </div>
                {mode === 'package' && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Pacote</span>
                    <span className="font-medium text-orange-600">
                      {selectionItems.map((s) => s.label ?? 'Preço fechado').join(', ')}
                    </span>
                  </div>
                )}
                {selectionItems.some((s) => s.promo) && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Economia</span>
                    <span className="font-medium text-green-600">
                      {brl(selectionItems.reduce((sum, s) => sum + (s.promo ? s.basePrice - s.price : 0), 0))}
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
              Confirmar {selectionItems.length > 1 ? `${selectionItems.length} horários` : 'agendamento'}
              {totalWithCoupon > 0 ? ` · ${brl(totalWithCoupon)}` : ''}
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

// Tira horizontal de quadras (miniatura + nome) — troca a quadra sem sair da
// etapa de horários, mantendo a data escolhida.
function CourtSwitcher({
  courts,
  selectedId,
  onSelect,
}: {
  courts: PublicCourt[]
  selectedId: string
  onSelect: (court: PublicCourt) => void
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
      {courts.map((court) => {
        const selected = court.id === selectedId
        const photo = court.photos?.[0]
        const thumb = photo ? publicCourtPhotoUrl(photo.id) : court.imageUrl
        return (
          <button
            key={court.id}
            type="button"
            onClick={() => onSelect(court)}
            className={`shrink-0 flex items-center gap-2 rounded-full border pl-1.5 pr-3.5 py-1.5 text-sm font-semibold transition-colors ${
              selected
                ? 'border-orange-500 bg-orange-500 text-white shadow'
                : 'border-gray-200 bg-white text-gray-600 hover:border-orange-300'
            }`}
          >
            <span className="shrink-0 w-7 h-7 rounded-full overflow-hidden bg-gray-100">
              {thumb ? (
                <img src={thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
              ) : (
                <span className="flex w-full h-full items-center justify-center">
                  <MapPin size={12} className={selected ? 'text-white/70' : 'text-gray-400'} />
                </span>
              )}
            </span>
            {court.name}
          </button>
        )
      })}
    </div>
  )
}

// Foto principal grande + carrossel de miniaturas circulares (toque para
// trocar a foto em destaque). Cai no imageUrl antigo sem carrossel quando a
// arena ainda não subiu nenhuma foto nova.
function CourtPhotoCarousel({ court }: { court: PublicCourt }) {
  const photos = court.photos ?? []
  const [active, setActive] = useState(0)

  if (photos.length === 0) {
    if (!court.imageUrl) return null
    return <img src={court.imageUrl} alt={court.name} className="w-full h-40 object-cover rounded-2xl bg-gray-100" />
  }

  const activePhoto = photos[Math.min(active, photos.length - 1)]

  return (
    <div className="flex flex-col gap-2">
      <img
        src={publicCourtPhotoUrl(activePhoto.id)}
        alt={court.name}
        loading="lazy"
        className="w-full h-40 object-cover rounded-2xl bg-gray-100"
      />
      {photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((photo, i) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setActive(i)}
              className={`shrink-0 w-14 h-14 rounded-full overflow-hidden border-2 transition-colors ${
                i === active ? 'border-orange-500' : 'border-transparent'
              }`}
            >
              <img src={publicCourtPhotoUrl(photo.id)} alt="" loading="lazy" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// Faixa de dias da semana com paginação — troca o <input type="date"> nativo
// (que renderiza em branco em vários WebViews mobile) por um seletor visual
// com o mesmo padrão do link "Agendei Quadras": mês centralizado no topo,
// setas para navegar de 7 em 7 dias, dia selecionado em destaque.
function DateStrip({ value, minDate, onChange }: { value: string; minDate: string; onChange: (date: string) => void }) {
  const [windowStart, setWindowStart] = useState(() => new Date((value || minDate) + 'T00:00:00'))

  function toISO(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(windowStart)
    d.setDate(d.getDate() + i)
    return d
  })

  function shiftWeek(delta: number) {
    const next = new Date(windowStart)
    next.setDate(next.getDate() + delta * 7)
    if (delta < 0 && toISO(next) < minDate) return
    setWindowStart(next)
  }

  const monthName = windowStart.toLocaleDateString('pt-BR', { month: 'long' })
  const monthLabel = `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${windowStart.getFullYear()}`
  const canGoPrev = toISO(windowStart) > minDate

  return (
    <div className="flex flex-col gap-2">
      <p className="text-center text-sm font-bold text-gray-800">{monthLabel}</p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={!canGoPrev}
          onClick={() => shiftWeek(-1)}
          className="p-1 text-orange-500 disabled:text-gray-300 disabled:cursor-not-allowed"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex-1 grid grid-cols-7 gap-1">
          {days.map((d) => {
            const iso = toISO(d)
            const disabled = iso < minDate
            const selected = iso === value
            return (
              <button
                key={iso}
                type="button"
                disabled={disabled}
                onClick={() => onChange(iso)}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-2 text-xs font-semibold transition-colors ${
                  disabled
                    ? 'text-gray-300 cursor-not-allowed'
                    : selected
                    ? 'bg-orange-500 text-white shadow'
                    : 'text-gray-600 hover:bg-orange-50'
                }`}
              >
                <span className="text-[10px] uppercase opacity-80">{WEEKDAY_SHORT[d.getDay()]}</span>
                <span>{d.getDate()}</span>
              </button>
            )
          })}
        </div>
        <button type="button" onClick={() => shiftWeek(1)} className="p-1 text-orange-500">
          <ChevronRight size={18} />
        </button>
      </div>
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
