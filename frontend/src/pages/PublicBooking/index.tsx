import { useState, useEffect, useCallback, type CSSProperties, type ReactNode } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import {
  MapPin, ChevronLeft, ChevronRight, CalendarDays, Check, Flame, Tag, Clock, ArrowRight, MessageCircle, Navigation,
} from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import toast, { Toaster } from 'react-hot-toast'
import { formatPhone, formatDuration } from '../../utils/format'
import { isSlotPast, timesOverlap } from '../../utils/date'
import { usePublicSiteDarkMode } from '../../hooks/usePublicSiteDarkMode'
import { groupSlotsByShift, effectivePriceOf } from '../../utils/shifts'
import { whatsappLink } from '../../components/landing/sections/utils'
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

// Logo da arena (mesma escolhida no editor da Landing Page, módulo à parte)
// — bytes servidos pela mesma rota pública dos assets dela.
function publicLogoUrl(logoId: string): string {
  const base = import.meta.env.VITE_API_URL ?? ''
  return `${base}/api/public/landing-photos/${logoId}`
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
  themeColor: string | null
  logoId: string | null
  /** Contato preenchido na Landing Page (opcional) — mostrado no cabeçalho. */
  whatsapp?: string | null
  address?: string | null
}

// Vermelho da marca ArenaHub — usado enquanto a arena não escolheu uma cor
// própria na Landing Page (módulo à parte, ver themeColor em TenantInfo).
const DEFAULT_ACCENT = '#B80000'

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
  /** Turno em que este horário cai, se algum estiver configurado e ativo —
   *  agrupa a grade e habilita a promoção do turno quando 2+ horários dele
   *  forem selecionados juntos. */
  shiftKey?: string | null
  shiftName?: string | null
  shiftPromoPrice?: number | null
  shiftPromoLabel?: string | null
}

type Step = 'booking' | 'form' | 'success'

const WEEKDAY_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']
const WEEKDAY_TITLE = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Fonte display (condensada) da identidade das páginas públicas. */
const DISPLAY: CSSProperties = { fontFamily: "'Anton', Impact, sans-serif", fontWeight: 400, letterSpacing: '0.01em' }

function brl(v: number): string {
  return `R$ ${Number(v).toFixed(2).replace('.', ',')}`
}

/** "Sáb, 10 out" a partir de "2026-10-10". */
function shortDateLabel(iso: string): string {
  const d = new Date(iso + 'T12:00:00')
  return `${WEEKDAY_TITLE[d.getDay()]}, ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`
}

function fullDateLabel(iso: string): string {
  return new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR')
}

/** Texto legível sobre a cor de destaque da arena (escuro em cores claras
 *  como âmbar/amarelo, branco em cores escuras como o vermelho padrão). */
function readableTextOn(hex: string): string {
  let h = hex.trim().replace('#', '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  if (!/^[0-9a-f]{6}$/i.test(h)) return '#ffffff'
  const channel = (i: number) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const lum = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4)
  const contrastWhite = 1.05 / (lum + 0.05)
  const contrastDark = (lum + 0.05) / 0.0592 // #1a1104
  return contrastDark > contrastWhite ? '#1a1104' : '#ffffff'
}

const mix = (pct: number) => `color-mix(in srgb, var(--accent) ${pct}%, transparent)`

// Fixed full-viewport shell with its own internal scroll: prevents iOS/Android
// rubber-band bounce and sideways drag from revealing space beyond the page
// edges. All step content scrolls inside this frame instead of the body.
const PAGE_FRAME = 'fixed inset-0 overflow-y-auto overflow-x-hidden overscroll-none touch-pan-y'

const CARD_STYLE: CSSProperties = { background: 'var(--lp-card)', border: '1px solid var(--lp-linha)', boxShadow: 'var(--lp-sombra)' }

export default function PublicBookingPage() {
  const { slug } = useParams<{ slug: string }>()
  const [searchParams] = useSearchParams()
  const requestedCourtId = searchParams.get('court')

  // Mesma preferência de claro/escuro da Landing Page da arena (chave de
  // localStorage compartilhada) — sem botão próprio aqui, só herda o que o
  // cliente já escolheu (ex.: veio clicando num card de quadra na Landing).
  usePublicSiteDarkMode()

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
  const [couponOpen, setCouponOpen] = useState(false)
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

  // Seleciona a quadra automaticamente assim que a lista carrega — o cliente
  // já cai direto na tela de horários, podendo trocar de quadra pelas abas
  // sem precisar de uma etapa própria de escolha. Se chegou com "?court=" na
  // URL (link de uma modalidade específica na landing page), abre direto
  // naquela; senão cai na primeira da lista, como sempre.
  useEffect(() => {
    if (!selectedCourt && courts.length > 0) {
      const requested = requestedCourtId ? courts.find((c) => c.id === requestedCourtId) : undefined
      setSelectedCourt(requested ?? courts[0])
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
      setSlots(res.data.slots ?? [])
      setSelectedTimes([])
    } catch {
      setSlots([])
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

  // Cada etapa começa do topo (o conteúdo rola dentro do PAGE_FRAME, não no body).
  useEffect(() => {
    document.getElementById('public-booking-frame')?.scrollTo({ top: 0 })
  }, [step])

  function toggleTime(startTime: string) {
    setSelectedTimes((prev) =>
      prev.includes(startTime) ? prev.filter((t) => t !== startTime) : [...prev, startTime],
    )
  }

  // Horários cujo início já passou não fazem sentido pro cliente escolher —
  // somem da lista em vez de aparecer desabilitados como "Encerrado".
  const visibleSlots = slots.filter((s) => !isSlotPast(selectedDate, s.startTime))
  const chosenSlots = visibleSlots.filter((s) => selectedTimes.includes(s.startTime))

  const selectionItems = chosenSlots.map((s) => {
    // Promoção do turno (Manhã/Tarde/Noite): prevalece quando a seleção
    // atual reúne 2+ horários dele — o backend recalcula e cobra o mesmo
    // valor na criação (ver resolveBookingPricing/shiftCountOverride).
    const price = effectivePriceOf(s, chosenSlots)
    const shiftPromo = price < Number(s.price || 0)
    return {
      startTime: s.startTime, endTime: s.endTime, price, basePrice: Number(s.basePrice || 0),
      premium: s.premium, promo: s.promo || shiftPromo, promoLabel: shiftPromo ? (s.shiftPromoLabel ?? null) : (s.promoLabel ?? null), label: s.periodLabel ?? null,
    }
  }).sort((a, b) => a.startTime.localeCompare(b.startTime))

  const totalPrice = selectionItems.reduce((sum, s) => sum + s.price, 0)
  const couponDiscount = coupon ? Math.min(coupon.discountAmount, totalPrice) : 0
  const totalWithCoupon = Math.max(0, totalPrice - couponDiscount)
  const promoSavings = selectionItems.reduce((sum, s) => sum + (s.promo ? s.basePrice - s.price : 0), 0)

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
      <div className={`${PAGE_FRAME} landing-page-scope flex items-center justify-center`} style={{ background: 'var(--lp-creme)' }}>
        <Spinner size="lg" className="text-orange-500" />
      </div>
    )
  }

  if (networkError) {
    return (
      <div className={`${PAGE_FRAME} landing-page-scope flex flex-col items-center justify-center gap-4 px-6 text-center`} style={{ background: 'var(--lp-creme)', color: 'var(--lp-tinta-suave)' }}>
        <MapPin size={48} style={{ color: 'var(--lp-linha)' }} />
        <p className="text-xl font-semibold" style={{ color: 'var(--lp-tinta)' }}>Erro de conexão</p>
        <p className="text-sm">Não foi possível conectar ao servidor. Tente novamente em instantes.</p>
        <button
          onClick={() => setRetryKey(k => k + 1)}
          className="mt-2 px-5 py-2.5 text-white rounded-full text-sm font-semibold hover:opacity-90 transition-opacity"
          style={{ background: DEFAULT_ACCENT, boxShadow: 'var(--lp-sombra)' }}
        >
          Tentar novamente
        </button>
      </div>
    )
  }

  if (notFound || !tenant) {
    return (
      <div className={`${PAGE_FRAME} landing-page-scope flex flex-col items-center justify-center gap-4 px-6 text-center`} style={{ background: 'var(--lp-creme)', color: 'var(--lp-tinta-suave)' }}>
        <MapPin size={48} style={{ color: 'var(--lp-linha)' }} />
        <p className="text-xl font-semibold" style={{ color: 'var(--lp-tinta)' }}>Página não encontrada</p>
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

  // Cor da própria arena (mesma escolhida na Landing Page) em vez do vermelho
  // fixo do ArenaHub — assim cada arena tem o link de agendamento na sua cor.
  // Vira uma CSS custom property no container, herdada por todo mundo aqui
  // dentro (inclusive os componentes mais abaixo neste arquivo) sem precisar
  // passar como prop pra cada componente. `--accent-fg` é o texto legível
  // por cima dela (escuro em cores claras, branco em cores escuras).
  const accent = tenant.themeColor || DEFAULT_ACCENT
  const accentFg = readableTextOn(accent)
  const canSubmit = !!name.trim() && !!phone.trim() && consentGiven
  const showBookingBar = step === 'booking' && selectionItems.length > 0
  const showFormBar = step === 'form' && selectionItems.length > 0

  const submitLabel = `Confirmar ${selectionItems.length > 1 ? `${selectionItems.length} horários` : 'reserva'}`

  return (
    <div
      id="public-booking-frame"
      className={`${PAGE_FRAME} landing-page-scope`}
      style={{ '--accent': accent, '--accent-fg': accentFg, background: 'var(--lp-creme)', color: 'var(--lp-tinta)' } as CSSProperties}
    >
      <Toaster position="top-center" />

      <ArenaHeader tenant={tenant} />

      <main className={`${step === 'form' ? 'max-w-5xl' : 'max-w-xl'} mx-auto px-4 pt-6 sm:pt-8 ${showBookingBar || showFormBar ? 'pb-32 lg:pb-10' : 'pb-10'}`}>
        {step !== 'success' && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            {step === 'form' && (
              <button
                type="button"
                onClick={() => setStep('booking')}
                className="flex items-center gap-1.5 h-11 rounded-xl pl-2.5 pr-4 text-sm font-semibold transition-colors hover:border-[color:var(--accent)]"
                style={{ border: '1px solid var(--lp-linha)', background: 'var(--lp-card)', color: 'var(--lp-tinta)' }}
              >
                <ChevronLeft size={18} /> Trocar horário
              </button>
            )}
            <StepIndicator step={step} />
          </div>
        )}

        {step === 'booking' && courts.length === 0 && (
          <p className="text-sm text-center py-10" style={{ color: 'var(--lp-tinta-suave)' }}>Nenhuma quadra disponível no momento.</p>
        )}

        {/* Step: Choose court + date + slots (multi) */}
        {step === 'booking' && selectedCourt && selectedDate && (
          <div className="flex flex-col gap-7">
            {courts.length > 1 ? (
              <Section title="Quadra">
                <CourtSwitcher courts={courts} selectedId={selectedCourt.id} onSelect={switchCourt} />
                <CourtDetails court={selectedCourt} />
              </Section>
            ) : (
              <div className="flex flex-col gap-3">
                <h2 className="uppercase leading-none text-[28px]" style={{ color: 'var(--lp-tinta)' }}>{selectedCourt.name}</h2>
                <CourtDetails court={selectedCourt} />
              </div>
            )}

            <Section title="Dia">
              <DateStrip
                value={selectedDate}
                minDate={today}
                onChange={(d) => { setSelectedDate(d); setSelectedTimes([]) }}
              />
            </Section>

            <PromotionsBanner promotions={promotions} />

            <Section
              title="Horários"
              aside={
                <span className="text-xs text-right" style={{ color: 'var(--lp-tinta-suave)' }}>
                  {formatDuration(selectedCourt.slotMinutes)} cada · pode escolher mais de um
                </span>
              }
            >
              {visibleSlots.some((s) => s.premium) && (
                <p className="flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
                  <Flame size={13} className="text-amber-500 shrink-0" />
                  <span>Horários com destaque dourado são os <strong>mais desejados</strong>.</span>
                </p>
              )}

              {/* Se os horários são mostrados mais frequentemente do que a duração da
                  reserva (ex.: de 30 em 30 min, ocupando 1h cada), avisa uma vez em
                  vez de repetir o intervalo completo em cada horário. */}
              {selectedCourt.slotInterval != null && selectedCourt.slotInterval < selectedCourt.slotMinutes && (
                <p className="text-xs" style={{ color: 'var(--lp-tinta-suave)' }}>
                  Cada horário reserva {formatDuration(selectedCourt.slotMinutes)} de uso.
                </p>
              )}

              {slotsLoading ? (
                <div className="flex justify-center py-10"><Spinner size="lg" className="text-[var(--accent)]" /></div>
              ) : visibleSlots.length === 0 ? (
                <div className="rounded-2xl px-4 py-10 text-center" style={{ border: '1px dashed var(--lp-linha)' }}>
                  <p className="text-sm font-semibold" style={{ color: 'var(--lp-tinta)' }}>Nenhum horário disponível nesta data</p>
                  <p className="text-xs mt-1" style={{ color: 'var(--lp-tinta-suave)' }}>Tente outro dia na faixa acima.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-5">
                  {groupSlotsByShift(visibleSlots).map((group) => (
                    <div key={group.key} className="flex flex-col gap-2.5">
                      {(group.key !== 'OUTROS' || visibleSlots.some((s) => s.shiftKey)) && (
                        <p className="text-xs font-bold uppercase tracking-[0.08em]" style={{ color: 'var(--lp-tinta-suave)' }}>{group.label}</p>
                      )}
                      <div className="grid grid-cols-3 gap-2">
                        {group.slots.map((slot) => {
                          const isSelected = selectedTimes.includes(slot.startTime)
                          // Um horário já escolhido cobre sua duração inteira (ex.: 10:00
                          // escolhido cobre até 11:00) — qualquer outro horário que caia
                          // dentro dessa janela fica bloqueado pra seleção, mesmo que o
                          // servidor ainda não tenha essa reserva confirmada.
                          const coveringSlot = !isSelected
                            ? chosenSlots.find((s) => timesOverlap(slot.startTime, slot.endTime, s.startTime, s.endTime))
                            : undefined
                          const displayPrice = isSelected ? effectivePriceOf(slot, chosenSlots) : Number(slot.price)
                          const showsShiftPromo = isSelected && displayPrice < Number(slot.price)
                          return (
                            <SlotButton
                              key={slot.startTime}
                              slot={slot}
                              selected={isSelected}
                              coveringSlot={coveringSlot}
                              displayPrice={displayPrice}
                              promoLabel={(slot.promo || showsShiftPromo) ? ((showsShiftPromo ? slot.shiftPromoLabel : slot.promoLabel) ?? 'Promoção') : null}
                              onToggle={() => toggleTime(slot.startTime)}
                            />
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </div>
        )}

        {/* Step: Form */}
        {step === 'form' && selectedCourt && selectionItems.length > 0 && (
          <div className="grid gap-6 lg:gap-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start">
            <section className="order-2 lg:order-1 flex flex-col gap-5 min-w-0">
              <div>
                <h2 className="text-[30px] leading-none" style={{ color: 'var(--lp-tinta)' }}>Quase lá! Quem vai jogar?</h2>
                <p className="text-sm mt-2" style={{ color: 'var(--lp-tinta-suave)' }}>A arena usa esses dados para identificar sua reserva e falar com você se precisar.</p>
              </div>

              <div className="rounded-3xl p-5 sm:p-7 flex flex-col gap-5" style={CARD_STYLE}>
                <Field id="pb-name" label="Nome completo" required error={formErrors.name}>
                  <input
                    id="pb-name"
                    value={name}
                    onChange={(e) => { setName(e.target.value); setFormErrors((prev) => ({ ...prev, name: undefined })) }}
                    placeholder="Ex.: João da Silva"
                    autoComplete="name"
                    maxLength={100}
                    className={INPUT_CLASS}
                    style={inputStyle(!!formErrors.name)}
                  />
                </Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field id="pb-phone" label="WhatsApp" required error={formErrors.phone}>
                    <div className="flex h-[52px] rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-[color:var(--accent)]" style={inputStyle(!!formErrors.phone)}>
                      <span className="flex items-center px-3.5 text-sm font-semibold" style={{ color: 'var(--lp-tinta-suave)', borderRight: '1px solid var(--lp-linha)' }}>+55</span>
                      <input
                        id="pb-phone"
                        value={phone}
                        onChange={(e) => { setPhone(formatPhone(e.target.value)); setFormErrors((prev) => ({ ...prev, phone: undefined })) }}
                        placeholder="(11) 99999-9999"
                        inputMode="tel"
                        type="tel"
                        autoComplete="tel-national"
                        className="flex-1 min-w-0 bg-transparent px-3.5 text-base outline-none"
                        style={{ color: 'var(--lp-tinta)' }}
                      />
                    </div>
                  </Field>
                  <Field id="pb-email" label="E-mail" hint="(opcional)" error={formErrors.email}>
                    <input
                      id="pb-email"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setFormErrors((prev) => ({ ...prev, email: undefined })) }}
                      placeholder="voce@email.com"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      className={INPUT_CLASS}
                      style={inputStyle(!!formErrors.email)}
                    />
                  </Field>
                </div>

                {/* Consentimento LGPD */}
                <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => setConsentGiven(e.target.checked)}
                    className="mt-0.5 w-5 h-5 rounded shrink-0 accent-[var(--accent)]"
                  />
                  <span className="text-xs leading-relaxed" style={{ color: 'var(--lp-tinta-suave)' }}>
                    Li e concordo com a{' '}
                    <Link to="/privacidade" target="_blank" className="font-semibold underline hover:opacity-80" style={{ color: 'var(--lp-tinta)' }}>
                      Política de Privacidade
                    </Link>{' '}
                    e autorizo o uso dos meus dados para finalizar este agendamento, conforme a LGPD (Lei nº 13.709/2018).
                  </span>
                </label>
              </div>
            </section>

            {/* Resumo em formato de ingresso */}
            <aside aria-label="Resumo da reserva" className="order-1 lg:order-2 lg:sticky lg:top-6 rounded-3xl overflow-hidden" style={CARD_STYLE}>
              <TicketHead court={selectedCourt} onChange={() => setStep('booking')} />

              <div className="p-5 grid grid-cols-2 gap-3">
                <InfoTile icon={<CalendarDays size={14} />} label="Data" value={shortDateLabel(selectedDate)} sub={fullDateLabel(selectedDate)} />
                <InfoTile
                  icon={<Clock size={14} />}
                  label={selectionItems.length > 1 ? 'Horários' : 'Horário'}
                  value={selectionItems.length === 1 ? `${selectionItems[0].startTime} – ${selectionItems[0].endTime}` : `${selectionItems.length} horários`}
                  sub={`${formatDuration(selectedCourt.slotMinutes)} de jogo${selectionItems.length > 1 ? ' cada' : ''}`}
                />
              </div>

              <TicketDivider />

              <div className="p-5 flex flex-col gap-4">
                <div className="flex flex-col gap-2 text-sm">
                  {selectionItems.map((s) => (
                    <div key={s.startTime} className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 tabular-nums" style={{ color: 'var(--lp-tinta-suave)' }}>
                        {s.premium && <Flame size={12} className="text-amber-500" />}
                        {s.startTime} – {s.endTime}
                        {s.promo && s.promoLabel && <span className="text-[10px] font-bold uppercase text-green-700 dark:text-green-400">· {s.promoLabel}</span>}
                      </span>
                      <span className="tabular-nums font-medium" style={{ color: 'var(--lp-tinta)' }}>
                        {s.promo && s.basePrice > s.price && (
                          <span className="mr-1.5 text-xs line-through" style={{ color: 'var(--lp-tinta-suave)' }}>{brl(s.basePrice)}</span>
                        )}
                        {brl(s.price)}
                      </span>
                    </div>
                  ))}
                  {promoSavings > 0 && (
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--lp-tinta-suave)' }}>Economia</span>
                      <span className="font-medium text-green-700 dark:text-green-400 tabular-nums">{brl(promoSavings)}</span>
                    </div>
                  )}
                  {coupon && (
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--lp-tinta-suave)' }}>Cupom {coupon.code} ({coupon.discountPercent}%)</span>
                      <span className="font-medium text-green-700 dark:text-green-400 tabular-nums">− {brl(couponDiscount)}</span>
                    </div>
                  )}
                </div>

                {/* Cupom de desconto — recolhido até o cliente pedir */}
                {totalPrice > 0 && (
                  coupon ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="font-mono font-bold tracking-wide text-green-700 dark:text-green-400">{coupon.code}</p>
                        <p className="text-xs text-green-700 dark:text-green-400">
                          {coupon.discountPercent}% de desconto · você economiza {brl(couponDiscount)}
                        </p>
                      </div>
                      <button type="button" onClick={clearCoupon} className="h-11 px-1 text-xs font-semibold hover:text-red-500" style={{ color: 'var(--lp-tinta-suave)' }}>
                        Remover
                      </button>
                    </div>
                  ) : !couponOpen && !couponInput ? (
                    <button
                      type="button"
                      aria-expanded="false"
                      onClick={() => setCouponOpen(true)}
                      className="self-start flex items-center gap-2 h-11 text-sm font-semibold hover:opacity-80"
                      style={{ color: 'var(--lp-tinta)' }}
                    >
                      <Tag size={16} style={{ color: 'var(--accent)' }} />
                      <span className="underline underline-offset-4 decoration-[color:var(--accent)]">Tenho um cupom de desconto</span>
                    </button>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <label htmlFor="pb-coupon" className="text-sm font-semibold" style={{ color: 'var(--lp-tinta)' }}>Cupom de desconto</label>
                      <div className="flex items-stretch gap-2">
                        <input
                          id="pb-coupon"
                          autoFocus
                          value={couponInput}
                          onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponError(null) }}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleApplyCoupon() } }}
                          placeholder="Digite o código"
                          className="flex-1 min-w-0 h-12 rounded-xl px-3.5 text-base font-mono font-bold uppercase tracking-widest placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:normal-case outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
                          style={inputStyle(!!couponError)}
                        />
                        <button
                          type="button"
                          onClick={handleApplyCoupon}
                          disabled={!couponInput.trim() || couponChecking}
                          className="h-12 px-4 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{ border: '1px solid var(--accent)', color: 'var(--lp-tinta)' }}
                        >
                          {couponChecking && <Spinner size="sm" />}
                          Aplicar
                        </button>
                      </div>
                      {couponError && <p className="text-xs text-red-600 dark:text-red-400">{couponError}</p>}
                    </div>
                  )
                )}

                {totalPrice > 0 && (
                  <div className="flex items-end justify-between gap-3 pt-4" style={{ borderTop: '1px solid var(--lp-linha)' }}>
                    <span className="text-base font-semibold pb-1" style={{ color: 'var(--lp-tinta-suave)' }}>Total</span>
                    <span className="text-right">
                      {coupon && couponDiscount > 0 && (
                        <span className="block text-sm line-through tabular-nums" style={{ color: 'var(--lp-tinta-suave)' }}>{brl(totalPrice)}</span>
                      )}
                      <span className={`text-[40px] leading-none tabular-nums ${ACCENT_TEXT}`} style={DISPLAY}>{brl(totalWithCoupon)}</span>
                    </span>
                  </div>
                )}

                <div className="hidden lg:flex flex-col gap-2">
                  <PrimaryButton onClick={handleSubmit} disabled={!canSubmit} loading={submitting} className="w-full h-14 text-lg">
                    {submitLabel} <ArrowRight size={20} />
                  </PrimaryButton>
                  {!canSubmit && !submitting && <SubmitHint />}
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* Step: Success */}
        {step === 'success' && (
          <div className="flex flex-col items-center gap-6 py-6 text-center">
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)', boxShadow: `0 0 0 10px ${mix(18)}, 0 16px 40px ${mix(30)}` }}
            >
              <Check size={40} strokeWidth={3} />
            </div>
            <div>
              <h2 className="uppercase text-[38px] leading-none mb-3" style={{ color: 'var(--lp-tinta)' }}>
                {confirmedTimes.length > 1 ? `${confirmedTimes.length} reservas confirmadas!` : 'Reserva confirmada!'}
              </h2>
              <p className="text-sm max-w-sm mx-auto" style={{ color: 'var(--lp-tinta-suave)' }}>
                Seu horário foi reservado com sucesso. Em breve entraremos em contato para confirmar.
              </p>
            </div>
            {selectedCourt && (
              <div className="rounded-3xl w-full text-left overflow-hidden" style={CARD_STYLE}>
                <div className="flex items-center gap-3 p-5" style={{ borderBottom: '1px solid var(--lp-linha)' }}>
                  <ArenaLogo tenant={tenant} size={44} />
                  <div className="min-w-0">
                    <p className="text-xl leading-none uppercase" style={{ ...DISPLAY, color: 'var(--lp-tinta)' }}>{selectedCourt.name}</p>
                    <p className="text-xs mt-1 truncate" style={{ color: 'var(--lp-tinta-suave)' }}>{[tenant.name, tenant.address].filter(Boolean).join(' · ')}</p>
                  </div>
                </div>
                <div className="p-5 grid grid-cols-2 gap-4">
                  <SummaryItem label="Data" value={shortDateLabel(selectedDate)} big />
                  <SummaryItem label="Nome" value={name} />
                  <div className="col-span-2">
                    <SummaryItem label={confirmedTimes.length > 1 ? 'Horários confirmados' : 'Horário'} value={confirmedTimes.join(', ')} big />
                  </div>
                  {failedTimes.length > 0 && (
                    <div className="col-span-2 rounded-xl px-3 py-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
                      <p className="text-xs font-semibold text-red-700 dark:text-red-300">Não confirmados</p>
                      <p className="text-sm text-red-700 dark:text-red-300">{failedTimes.join(', ')}</p>
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="w-full flex flex-col gap-2.5">
              {(tenant.address || tenant.whatsapp) && (
                <div className={`grid gap-2.5 ${tenant.address && tenant.whatsapp ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {tenant.address && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(tenant.address)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={SECONDARY_BUTTON}
                      style={{ border: '1px solid var(--lp-linha)', color: 'var(--lp-tinta)', background: 'var(--lp-card)' }}
                    >
                      <Navigation size={17} /> Como chegar
                    </a>
                  )}
                  {tenant.whatsapp && (
                    <a
                      href={whatsappLink(tenant.whatsapp)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={SECONDARY_BUTTON}
                      style={{ border: '1px solid var(--lp-linha)', color: 'var(--lp-tinta)', background: 'var(--lp-card)' }}
                    >
                      <MessageCircle size={17} /> Falar com a arena
                    </a>
                  )}
                </div>
              )}
              <button type="button" onClick={resetAll} className="h-11 text-sm font-semibold hover:opacity-80" style={{ color: 'var(--lp-tinta)' }}>
                <span className="underline underline-offset-4 decoration-[color:var(--accent)]">Fazer outra reserva</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Footer LGPD */}
      <footer className={`py-5 text-center space-y-1 ${showBookingBar || showFormBar ? 'pb-32 lg:pb-5' : ''}`} style={{ borderTop: '1px solid var(--lp-linha)' }}>
        <p className="text-xs" style={{ color: 'var(--lp-tinta-suave)' }}>Powered by <span className="font-semibold">ArenaHub</span> · MK Sistemas</p>
        <p className="text-xs space-x-2" style={{ color: 'var(--lp-tinta-suave)' }}>
          <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className="hover:opacity-80 underline transition-opacity">Política de Privacidade</Link>
          <span>·</span>
          <Link to="/termos" target="_blank" rel="noopener noreferrer" className="hover:opacity-80 underline transition-opacity">Termos de Uso</Link>
        </p>
      </footer>

      {/* Barra fixa — etapa de horários: resumo + continuar */}
      {showBookingBar && (
        <BottomBar>
          <div className="flex-1 min-w-0">
            <p className="text-xs truncate" style={{ color: 'var(--lp-tinta-suave)' }}>
              {shortDateLabel(selectedDate)} ·{' '}
              {selectionItems.length === 1
                ? `${selectionItems[0].startTime} – ${selectionItems[0].endTime}`
                : `${selectionItems.length} horários (${selectionItems.map((s) => s.startTime).join(', ')})`}
            </p>
            <p className="text-[26px] leading-tight tabular-nums" style={{ ...DISPLAY, color: 'var(--lp-tinta)' }}>{brl(totalPrice)}</p>
          </div>
          <PrimaryButton onClick={() => setStep('form')} className="h-[52px] px-6 text-base">
            Continuar <ArrowRight size={18} />
          </PrimaryButton>
        </BottomBar>
      )}

      {/* Barra fixa — etapa de dados, só no celular (no desktop o botão fica no resumo) */}
      {showFormBar && (
        <BottomBar className="lg:hidden">
          <div className="flex-1 min-w-0">
            <p className="text-xs" style={{ color: 'var(--lp-tinta-suave)' }}>{canSubmit ? 'Total' : 'Preencha nome, WhatsApp e aceite a política'}</p>
            <p className={`text-[26px] leading-tight tabular-nums ${ACCENT_TEXT}`} style={DISPLAY}>{brl(totalWithCoupon)}</p>
          </div>
          <PrimaryButton onClick={handleSubmit} disabled={!canSubmit} loading={submitting} className="h-[52px] px-5 text-base">
            {submitLabel}
          </PrimaryButton>
        </BottomBar>
      )}
    </div>
  )
}

// Texto na cor da arena só no tema escuro — no fundo creme do tema claro
// cores claras (âmbar, amarelo) ficam sem contraste, então ali usa a tinta.
const ACCENT_TEXT = 'text-[color:var(--lp-tinta)] dark:text-[color:var(--accent)]'
const INPUT_CLASS = 'w-full h-[52px] rounded-xl px-4 text-base outline-none focus:ring-2 focus:ring-[color:var(--accent)]'
const SECONDARY_BUTTON = 'h-[50px] rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 hover:border-[color:var(--accent)]'

function inputStyle(hasError: boolean): CSSProperties {
  return {
    background: 'var(--lp-creme)',
    color: 'var(--lp-tinta)',
    border: `1px solid ${hasError ? '#dc2626' : 'var(--lp-linha)'}`,
  }
}

// ─── Cabeçalho da arena ─────────────────────────────────────────────────────
// Faixa escura com o desenho de uma quadra na cor da arena, logo, nome,
// endereço e WhatsApp (os dois últimos só aparecem se preenchidos na Landing).
function ArenaHeader({ tenant }: { tenant: TenantInfo }) {
  return (
    <header className="relative overflow-hidden text-white" style={{ background: 'var(--lp-verde-2)' }}>
      <svg
        aria-hidden="true"
        width="620"
        height="300"
        viewBox="0 0 620 300"
        fill="none"
        className="absolute -right-40 sm:-right-16 -top-6 opacity-25 pointer-events-none"
        style={{ color: 'var(--accent)' }}
      >
        <rect x="10" y="10" width="600" height="280" rx="6" stroke="currentColor" strokeWidth="3" />
        <line x1="310" y1="10" x2="310" y2="290" stroke="currentColor" strokeWidth="3" />
        <circle cx="310" cy="150" r="56" stroke="currentColor" strokeWidth="3" />
        <circle cx="310" cy="150" r="5" fill="currentColor" />
        <path d="M10 70 H90 Q130 150 90 230 H10" stroke="currentColor" strokeWidth="3" />
        <path d="M610 70 H530 Q490 150 530 230 H610" stroke="currentColor" strokeWidth="3" />
      </svg>
      <div className="relative max-w-5xl mx-auto px-4 py-6 sm:py-9 flex items-center gap-4">
        <ArenaLogo tenant={tenant} size={64} shadow />
        <div className="flex-1 min-w-0">
          <h1 className="uppercase leading-[0.95]" style={{ fontSize: 'clamp(1.6rem, 5vw, 2.6rem)' }}>{tenant.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/75">
            {tenant.address && (
              <span className="flex items-center gap-1.5 min-w-0"><MapPin size={14} className="shrink-0" /><span className="truncate">{tenant.address}</span></span>
            )}
            <span className="flex items-center gap-1.5"><CalendarDays size={14} className="shrink-0" />Agendamento online</span>
          </div>
        </div>
        {tenant.whatsapp && (
          <a
            href={whatsappLink(tenant.whatsapp)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Falar com a arena no WhatsApp"
            className="shrink-0 flex items-center justify-center gap-2 h-11 w-11 sm:w-auto sm:px-5 rounded-full border border-white/20 bg-black/20 text-sm font-semibold text-white hover:bg-black/30"
          >
            <MessageCircle size={18} />
            <span className="hidden sm:inline">Falar com a arena</span>
          </a>
        )}
      </div>
    </header>
  )
}

function ArenaLogo({ tenant, size, shadow }: { tenant: TenantInfo; size: number; shadow?: boolean }) {
  const box: CSSProperties = { width: size, height: size, boxShadow: shadow ? '0 10px 28px rgba(0,0,0,0.35)' : undefined }
  if (tenant.logoId) {
    return (
      <span className="shrink-0 rounded-2xl bg-white overflow-hidden flex items-center justify-center" style={box}>
        <img src={publicLogoUrl(tenant.logoId)} alt={tenant.name} className="w-full h-full object-cover" />
      </span>
    )
  }
  return (
    <span className="shrink-0 rounded-2xl flex items-center justify-center" style={{ ...box, background: 'var(--accent)', color: 'var(--accent-fg)' }}>
      <CalendarDays size={Math.round(size * 0.42)} />
    </span>
  )
}

// ─── Etapas ────────────────────────────────────────────────────────────────
function StepIndicator({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: 'booking', label: 'Horário' },
    { key: 'form', label: 'Seus dados' },
  ]
  const current = steps.findIndex((s) => s.key === step)
  return (
    <ol aria-label="Etapas do agendamento" className="flex items-center gap-2.5 flex-1 min-w-[240px] sm:flex-none sm:min-w-[320px] text-sm font-semibold">
      {steps.map((s, i) => {
        const done = i < current
        const active = i === current
        return (
          <li key={s.key} aria-current={active ? 'step' : undefined} className="contents">
            {i > 0 && <span aria-hidden="true" className="flex-1 h-0.5 rounded-full" style={{ background: i <= current ? 'var(--accent)' : 'var(--lp-linha)' }} />}
            <span className="flex items-center gap-2 whitespace-nowrap" style={{ color: active ? 'var(--lp-tinta)' : 'var(--lp-tinta-suave)' }}>
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
                style={
                  done ? { background: 'var(--accent)', color: 'var(--accent-fg)' }
                  : active ? { border: '2px solid var(--accent)', color: 'var(--accent)', boxShadow: `0 0 0 4px ${mix(18)}` }
                  : { border: '2px solid var(--lp-linha)' }
                }
              >
                {done ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              {s.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="uppercase text-[22px] leading-none" style={{ color: 'var(--lp-tinta)' }}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

// ─── Horário (botão da grade) ───────────────────────────────────────────────
function SlotButton({
  slot, selected, coveringSlot, displayPrice, promoLabel, onToggle,
}: {
  slot: AvailabilitySlot
  selected: boolean
  coveringSlot?: AvailabilitySlot
  displayPrice: number
  promoLabel: string | null
  onToggle: () => void
}) {
  if (!slot.available) {
    return (
      <button
        type="button"
        disabled
        aria-label={`${slot.startTime} ocupado`}
        className="h-[68px] rounded-xl flex flex-col items-center justify-center cursor-not-allowed"
        style={{ border: '1px dashed var(--lp-linha)', color: 'var(--lp-tinta-suave)' }}
      >
        <span className="text-[17px] line-through opacity-70 tabular-nums">{slot.startTime}</span>
        <span className="text-[11px] tracking-wide">ocupado</span>
      </button>
    )
  }

  if (coveringSlot) {
    return (
      <button
        type="button"
        disabled
        title={`Já coberto pelo horário selecionado (${coveringSlot.startTime} às ${coveringSlot.endTime})`}
        className="h-[68px] rounded-xl flex flex-col items-center justify-center cursor-not-allowed"
        style={{ border: `1px dashed ${mix(55)}`, background: mix(8), color: 'var(--lp-tinta-suave)' }}
      >
        <span className="text-[17px] tabular-nums opacity-70">{slot.startTime}</span>
        <span className="text-[11px]">incluso no {coveringSlot.startTime}</span>
      </button>
    )
  }

  if (selected) {
    return (
      <button
        type="button"
        aria-pressed="true"
        onClick={onToggle}
        className="relative h-[68px] rounded-xl flex flex-col items-center justify-center shadow-md active:scale-[0.97] transition-transform"
        style={{ background: 'var(--accent)', color: 'var(--accent-fg)', boxShadow: `0 8px 20px ${mix(35)}` }}
      >
        <span className="flex items-center gap-1 text-[19px] leading-none tabular-nums" style={DISPLAY}>
          <Check size={15} strokeWidth={3} />{slot.startTime}
        </span>
        <span className="text-[11px] font-semibold mt-1 opacity-90">até {slot.endTime}{displayPrice > 0 ? ` · ${brl(displayPrice)}` : ''}</span>
        {promoLabel && <span className="absolute -top-2 right-1.5 max-w-[90%] truncate text-[9px] font-bold uppercase text-white bg-green-600 px-1.5 py-0.5 rounded-full">{promoLabel}</span>}
      </button>
    )
  }

  const premium = slot.premium
  return (
    <button
      type="button"
      aria-pressed="false"
      onClick={onToggle}
      title={premium ? (slot.periodLabel ?? 'Horário mais desejado') : undefined}
      className={`relative h-[68px] rounded-xl flex flex-col items-center justify-center active:scale-[0.97] transition-all hover:border-[color:var(--accent)] ${
        premium ? 'bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700' : ''
      }`}
      style={!premium ? { background: 'var(--lp-card)', border: '1px solid var(--lp-linha)', color: 'var(--lp-tinta)' } : { color: 'var(--lp-tinta)' }}
    >
      <span className="flex items-center gap-1 text-[19px] leading-none tabular-nums" style={DISPLAY}>
        {premium && <Flame size={13} className="text-amber-500" />}{slot.startTime}
      </span>
      {displayPrice > 0 && (
        <span className="text-[11px] mt-1 tabular-nums">
          {promoLabel && <span className="line-through mr-1" style={{ color: 'var(--lp-tinta-suave)' }}>{brl(Number(slot.basePrice ?? slot.price))}</span>}
          <span className={promoLabel ? 'font-bold text-green-700 dark:text-green-400' : ''} style={!promoLabel ? { color: 'var(--lp-tinta-suave)' } : undefined}>{brl(displayPrice)}</span>
        </span>
      )}
      {promoLabel && <span className="absolute -top-2 right-1.5 max-w-[90%] truncate text-[9px] font-bold uppercase text-white bg-green-600 px-1.5 py-0.5 rounded-full">{promoLabel}</span>}
    </button>
  )
}

// ─── Resumo (ingresso) ──────────────────────────────────────────────────────
function TicketHead({ court, onChange }: { court: PublicCourt; onChange: () => void }) {
  const cover = court.photos?.[0] ? publicCourtPhotoUrl(court.photos[0].id) : court.imageUrl
  return (
    <div className="relative h-[120px] overflow-hidden flex items-end p-5" style={{ background: 'var(--lp-verde-2)' }}>
      {cover ? (
        <>
          <img src={cover} alt="" className="absolute inset-0 w-full h-full object-cover" />
          <span aria-hidden="true" className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(10,20,22,0.85), rgba(10,20,22,0.15))' }} />
        </>
      ) : (
        <svg aria-hidden="true" width="360" height="180" viewBox="0 0 360 180" fill="none" className="absolute -right-10 -top-8 opacity-40" style={{ color: 'var(--accent)' }}>
          <rect x="6" y="6" width="348" height="168" rx="4" stroke="currentColor" strokeWidth="2.5" />
          <line x1="180" y1="6" x2="180" y2="174" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="180" cy="90" r="34" stroke="currentColor" strokeWidth="2.5" />
        </svg>
      )}
      <div className="relative flex items-end justify-between gap-3 w-full text-white">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-white/75">Sua quadra</p>
          <p className="text-[26px] leading-[1.05] uppercase line-clamp-2" style={DISPLAY}>{court.name}</p>
        </div>
        <button type="button" onClick={onChange} className="shrink-0 h-9 px-3 rounded-full bg-black/30 border border-white/20 text-xs font-semibold hover:bg-black/40">
          Alterar
        </button>
      </div>
    </div>
  )
}

function InfoTile({ icon, label, value, sub }: { icon: ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl px-4 py-3 flex flex-col gap-1 min-w-0" style={{ background: 'var(--lp-creme)' }}>
      <span className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--lp-tinta-suave)' }}>{icon}{label}</span>
      <span className="text-[19px] sm:text-[21px] leading-tight tabular-nums whitespace-nowrap" style={{ ...DISPLAY, color: 'var(--lp-tinta)' }}>{value}</span>
      <span className="text-xs" style={{ color: 'var(--lp-tinta-suave)' }}>{sub}</span>
    </div>
  )
}

/** Linha picotada com os "furos" laterais do ingresso. */
function TicketDivider() {
  return (
    <div aria-hidden="true" className="relative mx-5 border-t-2 border-dashed" style={{ borderColor: 'var(--lp-linha)' }}>
      <span className="absolute -left-[32px] -top-[12px] w-[22px] h-[22px] rounded-full" style={{ background: 'var(--lp-creme)' }} />
      <span className="absolute -right-[32px] -top-[12px] w-[22px] h-[22px] rounded-full" style={{ background: 'var(--lp-creme)' }} />
    </div>
  )
}

function SummaryItem({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs" style={{ color: 'var(--lp-tinta-suave)' }}>{label}</p>
      <p className={big ? 'text-[22px] leading-tight tabular-nums' : 'text-sm font-semibold mt-0.5 truncate'} style={big ? { ...DISPLAY, color: 'var(--lp-tinta)' } : { color: 'var(--lp-tinta)' }}>{value}</p>
    </div>
  )
}

// ─── Formulário ────────────────────────────────────────────────────────────
function Field({ id, label, required, hint, error, children }: { id: string; label: string; required?: boolean; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <label htmlFor={id} className="text-sm font-semibold" style={{ color: 'var(--lp-tinta)' }}>
        {label}
        {required && <span style={{ color: 'var(--accent)' }}> *</span>}
        {hint && <span className="font-normal" style={{ color: 'var(--lp-tinta-suave)' }}> {hint}</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  )
}

function SubmitHint() {
  return <p className="text-xs text-center" style={{ color: 'var(--lp-tinta-suave)' }}>Preencha nome, WhatsApp e aceite a Política de Privacidade para confirmar.</p>
}

function PrimaryButton({
  onClick, disabled, loading, className = '', children,
}: { onClick: () => void; disabled?: boolean; loading?: boolean; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={`shrink-0 rounded-2xl font-bold flex items-center justify-center gap-2 transition-transform active:scale-[0.98] hover:brightness-95 disabled:cursor-not-allowed disabled:active:scale-100 ${className}`}
      style={
        disabled && !loading
          ? { background: 'var(--lp-linha)', color: 'var(--lp-tinta-suave)' }
          : { background: 'var(--accent)', color: 'var(--accent-fg)', boxShadow: `0 10px 26px ${mix(30)}` }
      }
    >
      {loading && <Spinner size="sm" />}
      {children}
    </button>
  )
}

function BottomBar({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={`fixed bottom-0 left-0 right-0 z-20 px-4 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] ${className}`}
      style={{ background: 'var(--lp-card)', borderTop: '1px solid var(--lp-linha)', boxShadow: '0 -12px 30px rgba(0,0,0,0.18)' }}
    >
      <div className="max-w-xl mx-auto flex items-center gap-4">{children}</div>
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
    <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-4 flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-sm font-bold text-amber-800 dark:text-amber-300">
        <Tag size={14} /> Promoções do dia
      </p>
      {promotions.map((p) => (
        <div key={p.id} className="text-sm text-amber-900 dark:text-amber-200">
          <span className="font-semibold">{p.name}</span> — {benefit(p)}
          {p.startTime && p.endTime && <span className="text-amber-800 dark:text-amber-400"> · {p.startTime} às {p.endTime}</span>}
          {p.items.length > 0 && (
            <span className="block text-xs text-amber-800 dark:text-amber-400">
              {p.items.map((i) => i.name).filter(Boolean).join(', ')}
            </span>
          )}
          {p.description && <span className="block text-xs text-amber-800 dark:text-amber-400">{p.description}</span>}
        </div>
      ))}
    </div>
  )
}

// Cards de quadra (miniatura + nome + preço) — troca a quadra sem sair da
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
    <div className="flex gap-2.5 overflow-x-auto pb-1 -mx-4 px-4 scroll-px-4 snap-x">
      {courts.map((court) => {
        const selected = court.id === selectedId
        const photo = court.photos?.[0]
        const thumb = photo ? publicCourtPhotoUrl(photo.id) : court.imageUrl
        return (
          <button
            key={court.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(court)}
            className="snap-start shrink-0 w-[168px] flex items-center gap-2.5 rounded-2xl p-2 pr-3 text-left transition-colors"
            style={
              selected
                ? { border: '2px solid var(--accent)', background: mix(12), color: 'var(--lp-tinta)' }
                : { border: '1px solid var(--lp-linha)', background: 'var(--lp-card)', color: 'var(--lp-tinta)' }
            }
          >
            <span className="shrink-0 w-11 h-11 rounded-xl overflow-hidden" style={{ background: 'var(--lp-creme-2)' }}>
              {thumb ? (
                <img src={thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
              ) : (
                <span className="flex w-full h-full items-center justify-center">
                  <MapPin size={16} style={{ color: 'var(--lp-tinta-suave)' }} />
                </span>
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight line-clamp-2">{court.name}</span>
              {Number(court.pricePerSlot) > 0 && (
                <span className="block text-xs mt-0.5" style={{ color: 'var(--lp-tinta-suave)' }}>
                  {brl(Number(court.pricePerSlot))} / {formatDuration(court.slotMinutes)}
                </span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// Modalidade/descrição da quadra escolhida + fotos.
function CourtDetails({ court }: { court: PublicCourt }) {
  const info = [court.type, court.description].filter(Boolean).join(' · ')
  return (
    <>
      {info && <p className="text-sm -mt-1" style={{ color: 'var(--lp-tinta-suave)' }}>{info}</p>}
      <CourtPhotoCarousel court={court} />
    </>
  )
}

// Foto principal grande + carrossel de miniaturas (toque para trocar a foto
// em destaque). Cai no imageUrl antigo sem carrossel quando a arena ainda não
// subiu nenhuma foto nova.
function CourtPhotoCarousel({ court }: { court: PublicCourt }) {
  const photos = court.photos ?? []
  const [active, setActive] = useState(0)

  if (photos.length === 0) {
    if (!court.imageUrl) return null
    return <img src={court.imageUrl} alt={court.name} className="w-full h-44 object-cover rounded-3xl" style={{ background: 'var(--lp-creme-2)', boxShadow: 'var(--lp-sombra)' }} />
  }

  const activePhoto = photos[Math.min(active, photos.length - 1)]

  return (
    <div className="flex flex-col gap-2">
      <img
        src={publicCourtPhotoUrl(activePhoto.id)}
        alt={court.name}
        loading="lazy"
        className="w-full h-44 object-cover rounded-3xl"
        style={{ background: 'var(--lp-creme-2)', boxShadow: 'var(--lp-sombra)' }}
      />
      {photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((photo, i) => (
            <button
              key={photo.id}
              type="button"
              aria-label={`Foto ${i + 1}`}
              onClick={() => setActive(i)}
              className="shrink-0 w-14 h-14 rounded-xl overflow-hidden border-2 transition-colors"
              style={{ borderColor: i === active ? 'var(--accent)' : 'transparent' }}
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
// (que renderiza em branco em vários WebViews mobile) por um seletor visual:
// mês no topo, setas para navegar de 7 em 7 dias, dia selecionado em destaque.
function DateStrip({
  value,
  minDate,
  onChange,
}: {
  value: string
  minDate: string
  onChange: (date: string) => void
}) {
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
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="Semana anterior"
          disabled={!canGoPrev}
          onClick={() => shiftWeek(-1)}
          className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed"
          style={{ color: 'var(--lp-tinta)' }}
        >
          <ChevronLeft size={20} />
        </button>
        <p className="text-sm font-semibold" style={{ color: 'var(--lp-tinta)' }}>{monthLabel}</p>
        <button
          type="button"
          aria-label="Próxima semana"
          onClick={() => shiftWeek(1)}
          className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center"
          style={{ color: 'var(--lp-tinta)' }}
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const iso = toISO(d)
          const disabled = iso < minDate
          const selected = iso === value
          const isToday = iso === minDate
          return (
            <button
              key={iso}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(iso)}
              className="h-[72px] flex flex-col items-center justify-center gap-1 rounded-2xl transition-colors disabled:cursor-not-allowed disabled:opacity-35"
              style={
                selected
                  ? { background: 'var(--accent)', color: 'var(--accent-fg)', boxShadow: `0 8px 20px ${mix(30)}` }
                  : { background: 'var(--lp-card)', border: '1px solid var(--lp-linha)', color: 'var(--lp-tinta)' }
              }
            >
              <span className="text-[10px] font-bold uppercase tracking-wide" style={!selected ? { color: 'var(--lp-tinta-suave)' } : undefined}>
                {isToday ? 'HOJE' : WEEKDAY_SHORT[d.getDay()]}
              </span>
              <span className="text-[24px] leading-none tabular-nums" style={DISPLAY}>{d.getDate()}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
