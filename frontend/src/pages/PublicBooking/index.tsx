import { useState, useEffect, useCallback, type CSSProperties, type ReactNode } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import {
  MapPin, ChevronLeft, ChevronRight, CalendarDays, Check, Flame, Tag, Clock, ArrowRight, MessageCircle, Navigation,
} from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import toast, { Toaster } from 'react-hot-toast'
import { formatPhone, formatDuration, formatCurrency, formatPersonName } from '../../utils/format'
import { isSlotPast, timesOverlap } from '../../utils/date'
import { usePublicSiteDarkMode } from '../../hooks/usePublicSiteDarkMode'
import { groupSlotsByShift, effectivePriceOf } from '../../utils/shifts'
import { whatsappLink } from '../../components/landing/sections/utils'
import { RotatingSessions } from './RotatingSessions'
import { PixCheckoutModal } from './PixCheckoutModal'
import {
  publicApi,
  createBookingBatchWithCoupon,
  validateCoupon,
  listPublicPromotions,
  type PublicCouponResult,
  type PublicPromotion,
  type PublicPaymentSettings,
  type PixCheckout,
  type BatchBookingResponse,
  startPixCheckout,
} from '../../api/public.api'
import { DepositSummary, depositAmount } from './PaymentChoice'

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
  /** Cobrança via Pix na reserva (sinal em %, pagar no local); null = o link não cobra. */
  payment?: PublicPaymentSettings | null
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
  /** Sessão rotativa: faixa inteira, valor por pessoa e vagas (ver RotatingSessions). */
  rotating?: boolean
  capacity?: number | null
  participants?: number
  spotsLeft?: number | null
  /** Adicionais de horário (opção da arena): extensões possíveis a partir do
   *  fim deste horário, com o valor exato de cada uma. */
  addons?: { minutes: number; price: number }[]
}

type Step = 'booking' | 'form' | 'success'

const WEEKDAY_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']
const WEEKDAY_TITLE = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Fonte display (Montserrat itálico) dos títulos e números de destaque. */
const DISPLAY: CSSProperties = { fontStyle: 'italic', fontWeight: 800, letterSpacing: '-0.02em' }

// Duração de um bloco de horários em minutos ("00:00" no fim = meia-noite).
function blockMinutes({ startTime, endTime }: { startTime: string; endTime: string }): number {
  const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
  const diff = toMin(endTime) - toMin(startTime)
  return diff > 0 ? diff : diff + 24 * 60
}

function timeToMin(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

function minToTime(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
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

const CARD_STYLE: CSSProperties = { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', boxShadow: 'var(--shadow)' }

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
  // Pix da reserva (copia e cola + QR Code), quando a arena cobra via Pix no link público.
  // Pagamento aberto (popup do Pix com prazo); a reserva só nasce quando o pagamento é confirmado.
  const [checkout, setCheckout] = useState<PixCheckout | null>(null)
  // Valor do Pix que o cliente informou ter pago (para a mensagem de sucesso).
  const [paidAmount, setPaidAmount] = useState<number | null>(null)
  const [selectedCourt, setSelectedCourt] = useState<PublicCourt | null>(null)
  const [selectedDate, setSelectedDate] = useState('')
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [selectedTimes, setSelectedTimes] = useState<string[]>([])
  // Adicional de horário por bloco escolhido (minutos), ex.: { '18:00': 30 }.
  const [addonByBlock, setAddonByBlock] = useState<Record<string, number>>({})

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
  const upcomingSlots = slots.filter((s) => !isSlotPast(selectedDate, s.startTime))
  // Sessões rotativas (valor por pessoa, vagas) têm card próprio, fora da grade.
  const rotatingSlots = upcomingSlots.filter((s) => s.rotating)
  const visibleSlots = upcomingSlots.filter((s) => !s.rotating)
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

  // Horários seguidos viram uma reserva só: 10:00–11:00 + 11:00–12:00 =
  // 10:00–12:00. É assim que vão pro servidor (um agendamento, não dois) e
  // como aparecem no resumo. O preço de cada bloco é a soma dos horários dele
  // — o backend calcula igual (mesma promoção de turno, ver o lote).
  type SelectionItem = (typeof selectionItems)[number]
  const bookingBlocks = selectionItems.reduce<SelectionItem[]>((blocks, item) => {
    const last = blocks[blocks.length - 1]
    if (last && last.endTime === item.startTime) {
      blocks[blocks.length - 1] = {
        ...last,
        endTime: item.endTime,
        price: last.price + item.price,
        basePrice: last.basePrice + item.basePrice,
        premium: last.premium || item.premium,
        promo: last.promo || item.promo,
        promoLabel: last.promoLabel ?? item.promoLabel,
        label: last.label ?? item.label,
      }
    } else {
      blocks.push({ ...item })
    }
    return blocks
  }, [])

  // Adicional de horário escolhido por bloco (chave = início do bloco). Só é
  // oferecido o que cabe antes do próximo bloco escolhido.
  const blocksWithAddons = bookingBlocks.map((block, i) => {
    const last = chosenSlots.find((s) => s.endTime === block.endTime)
    const nextStart = bookingBlocks[i + 1]?.startTime
    const options = (last?.addons ?? []).filter((a) => !nextStart || timeToMin(block.endTime) + a.minutes <= timeToMin(nextStart))
    const chosen = options.find((a) => a.minutes === addonByBlock[block.startTime]) ?? null
    return {
      ...block,
      endTime: chosen ? minToTime(timeToMin(block.endTime) + chosen.minutes) : block.endTime,
      price: block.price + (chosen?.price ?? 0),
      addonOptions: options,
      addonMinutes: chosen?.minutes ?? 0,
      baseEndTime: block.endTime,
    }
  })

  const totalPrice = blocksWithAddons.reduce((sum, b) => sum + b.price, 0)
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
    setAddonByBlock({})
  }, [selectedTimes, selectedCourt, selectedDate])

  // O total mudou com o adicional: revalida o cupom também.
  useEffect(() => {
    setCoupon(null)
    setCouponError(null)
  }, [addonByBlock])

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

  // Resultado do envio (lote direto ou confirmação do Pix): mostra o que foi reservado.
  function showBookingResult({ results, couponError: batchCouponError }: BatchBookingResponse): boolean {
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
      return false
    }
    if (failed.length > 0) toast.error(`Horário(s) não reservado(s): ${failed.join(', ')}`)
    setStep('success')
    return true
  }

  async function handleSubmit() {
    if (!validateForm()) return
    if (blocksWithAddons.length === 0 || !selectedCourt || !slug) return
    setSubmitting(true)
    try {
      // Cada bloco de horários seguidos vira UM agendamento (10:00–12:00).
      const items = blocksWithAddons.map((item, index) => ({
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
        }))

      // Pagamento pelo link público: abre o Pix com prazo; a reserva só é criada quando o pagamento é confirmado.
      const paysNow = !!tenant?.payment && totalWithCoupon > 0
      if (paysNow) {
        setCheckout(await startPixCheckout(slug, items))
        return
      }

      // Sem pagamento no link: uma chamada cobrindo todos os horários; o backend
      // valida/cria cada um e manda uma notificação consolidada.
      showBookingResult(await createBookingBatchWithCoupon(slug, items))
    } catch (err) {
      const reason = err as { response?: { data?: { message?: string } } }
      toast.error(reason?.response?.data?.message || 'Erro ao confirmar agendamento')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className={`${PAGE_FRAME} font-sans flex items-center justify-center`} style={{ background: 'rgb(var(--background))' }}>
        <Spinner size="lg" className="text-primary-500" />
      </div>
    )
  }

  if (networkError) {
    return (
      <div className={`${PAGE_FRAME} font-sans flex flex-col items-center justify-center gap-4 px-6 text-center`} style={{ background: 'rgb(var(--background))', color: 'rgb(var(--fg-muted))' }}>
        <MapPin size={48} style={{ color: 'rgb(var(--border))' }} />
        <p className="text-xl font-semibold" style={{ color: 'rgb(var(--fg))' }}>Erro de conexão</p>
        <p className="text-sm">Não foi possível conectar ao servidor. Tente novamente em instantes.</p>
        <button
          onClick={() => setRetryKey(k => k + 1)}
          className="mt-2 px-5 py-2.5 text-white rounded-full text-sm font-semibold hover:opacity-90 transition-opacity"
          style={{ background: DEFAULT_ACCENT, boxShadow: 'var(--shadow)' }}
        >
          Tentar novamente
        </button>
      </div>
    )
  }

  if (notFound || !tenant) {
    return (
      <div className={`${PAGE_FRAME} font-sans flex flex-col items-center justify-center gap-4 px-6 text-center`} style={{ background: 'rgb(var(--background))', color: 'rgb(var(--fg-muted))' }}>
        <MapPin size={48} style={{ color: 'rgb(var(--border))' }} />
        <p className="text-xl font-semibold" style={{ color: 'rgb(var(--fg))' }}>Página não encontrada</p>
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
    setConfirmedTimes([]); setFailedTimes([]); setPaidAmount(null); setCheckout(null)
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
  // Esporte = modalidade (type) das quadras; a lista de quadras mostrada é a do esporte escolhido.
  const sports = Array.from(new Set(courts.map((c) => c.type).filter(Boolean)))
  const sportCourts = selectedCourt && selectedCourt.type ? courts.filter((c) => c.type === selectedCourt.type) : courts
  const showBookingBar = step === 'booking' && selectionItems.length > 0
  const showFormBar = step === 'form' && selectionItems.length > 0

  // Com pagamento pelo link: "Pagar e Reservar" (abre o Pix do valor da reserva).
  const paymentActive = !!tenant.payment && totalWithCoupon > 0
  const reservationAmount = paymentActive && tenant.payment ? depositAmount(totalWithCoupon, tenant.payment.depositPercent) : totalWithCoupon
  const submitLabel = paymentActive
    ? 'Pagar e Reservar'
    : blocksWithAddons.length > 1 ? `Reservar ${blocksWithAddons.length} horários` : 'Reservar horário'

  return (
    <div
      id="public-booking-frame"
      className={`${PAGE_FRAME} font-sans`}
      style={{ '--accent': accent, '--accent-fg': accentFg, background: 'rgb(var(--background))', color: 'rgb(var(--fg))' } as CSSProperties}
    >
      <Toaster position="top-center" />

      <ArenaHeader tenant={tenant} courts={courts} />

      <main className={`${step === 'form' ? 'max-w-5xl' : 'max-w-xl'} mx-auto px-4 pt-6 sm:pt-8 ${showBookingBar || showFormBar ? 'pb-32 lg:pb-10' : 'pb-10'}`}>
        {step !== 'success' && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            {step === 'form' && (
              <button
                type="button"
                onClick={() => setStep('booking')}
                className="flex items-center gap-1.5 h-11 rounded-xl pl-2.5 pr-4 text-sm font-semibold transition-colors hover:border-[color:var(--accent)]"
                style={{ border: '1px solid rgb(var(--border))', background: 'rgb(var(--surface))', color: 'rgb(var(--fg))' }}
              >
                <ChevronLeft size={18} /> Trocar horário
              </button>
            )}
            <StepIndicator step={step} />
          </div>
        )}

        {step === 'booking' && courts.length === 0 && (
          <p className="text-sm text-center py-10" style={{ color: 'rgb(var(--fg-muted))' }}>Nenhuma quadra disponível no momento.</p>
        )}

        {/* Step: Choose court + date + slots (multi) */}
        {step === 'booking' && selectedCourt && selectedDate && (
          <div className="flex flex-col gap-7">
            {sports.length > 1 && (
              <Section title="1. Esporte">
                <div className="flex gap-2 flex-wrap">
                  {sports.map((sport) => {
                    const active = sport === selectedCourt.type
                    return (
                      <button
                        key={sport}
                        type="button"
                        aria-pressed={active}
                        onClick={() => { const c = courts.find((x) => x.type === sport); if (c) switchCourt(c) }}
                        className={`h-10 px-4 rounded-full border text-[13.5px] font-semibold italic transition-colors ${
                          active ? 'bg-fg text-background border-fg' : 'bg-surface text-fg border-border hover:bg-surface-hover'
                        }`}
                      >
                        {sport}
                      </button>
                    )
                  })}
                </div>
              </Section>
            )}

            {sportCourts.length > 1 ? (
              <Section title={sports.length > 1 ? 'Quadra' : '1. Quadra'}>
                <CourtSwitcher courts={sportCourts} selectedId={selectedCourt.id} onSelect={switchCourt} />
                <CourtDetails court={selectedCourt} />
              </Section>
            ) : (
              <div className="flex flex-col gap-3">
                <h2 className="italic font-extrabold leading-tight text-[26px] break-words" style={{ color: 'rgb(var(--fg))' }}>{selectedCourt.name}</h2>
                <CourtDetails court={selectedCourt} />
              </div>
            )}

            <Section title="2. Dia">
              <DateStrip
                value={selectedDate}
                minDate={today}
                onChange={(d) => { setSelectedDate(d); setSelectedTimes([]) }}
              />
            </Section>

            <PromotionsBanner promotions={promotions} />

            <Section
              title="3. Horário"
              aside={
                <span className="text-xs text-right" style={{ color: 'rgb(var(--fg-muted))' }}>
                  {formatDuration(selectedCourt.slotMinutes)} cada · pode escolher mais de um
                </span>
              }
            >
              {visibleSlots.some((s) => s.premium) && (
                <p className="flex items-center gap-1.5 text-xs text-tone-amber-fg bg-tone-amber-bg rounded-xl px-3 py-2">
                  <Flame size={13} className="text-tone-amber-solid shrink-0" />
                  <span>Horários com destaque dourado são os <strong>mais desejados</strong>.</span>
                </p>
              )}

              {/* Se os horários são mostrados mais frequentemente do que a duração da
                  reserva (ex.: de 30 em 30 min, ocupando 1h cada), avisa uma vez em
                  vez de repetir o intervalo completo em cada horário. */}
              {selectedCourt.slotInterval != null && selectedCourt.slotInterval < selectedCourt.slotMinutes && (
                <p className="text-xs" style={{ color: 'rgb(var(--fg-muted))' }}>
                  Cada horário reserva {formatDuration(selectedCourt.slotMinutes)} de uso.
                </p>
              )}

              {!slotsLoading && slug && rotatingSlots.length > 0 && (
                <RotatingSessions
                  slug={slug}
                  courtId={selectedCourt.id}
                  date={selectedDate}
                  slots={rotatingSlots}
                  defaultName={name}
                  defaultPhone={phone}
                  onJoined={loadSlots}
                />
              )}

              {slotsLoading ? (
                <div className="flex justify-center py-10"><Spinner size="lg" className="text-[var(--accent)]" /></div>
              ) : visibleSlots.length === 0 && rotatingSlots.length > 0 ? null : visibleSlots.length === 0 ? (
                <div className="rounded-[10px] px-4 py-10 text-center" style={{ border: '1px dashed rgb(var(--border))' }}>
                  <p className="text-sm font-semibold" style={{ color: 'rgb(var(--fg))' }}>Nenhum horário disponível nesta data</p>
                  <p className="text-xs mt-1" style={{ color: 'rgb(var(--fg-muted))' }}>Tente outro dia na faixa acima.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-5">
                  {groupSlotsByShift(visibleSlots).map((group) => (
                    <div key={group.key} className="flex flex-col gap-2.5">
                      {(group.key !== 'OUTROS' || visibleSlots.some((s) => s.shiftKey)) && (
                        <p className="text-xs font-bold italic uppercase tracking-[0.08em]" style={{ color: 'rgb(var(--fg-muted))' }}>{group.label}</p>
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

              {blocksWithAddons.some((b) => b.addonOptions.length > 0) && (
                <div className="flex flex-col gap-3 rounded-xl p-4" style={{ border: '1px solid rgb(var(--border))', background: 'rgb(var(--surface))' }}>
                  <p className="text-sm font-bold italic" style={{ color: 'rgb(var(--fg))' }}>Quer mais tempo?</p>
                  {blocksWithAddons.filter((b) => b.addonOptions.length > 0).map((b) => (
                    <div key={b.startTime} className="flex flex-col gap-2">
                      <p className="text-xs" style={{ color: 'rgb(var(--fg-muted))' }}>
                        {b.startTime} às {b.baseEndTime}{b.addonMinutes > 0 ? ` → até ${b.endTime}` : ''}
                      </p>
                      <div className="flex gap-2 flex-wrap">
                        {b.addonOptions.map((a) => {
                          const active = b.addonMinutes === a.minutes
                          return (
                            <button
                              key={a.minutes}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setAddonByBlock((prev) => ({ ...prev, [b.startTime]: active ? 0 : a.minutes }))}
                              className="h-9 px-3 rounded-full text-[13px] font-semibold italic border transition-colors"
                              style={active
                                ? { background: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'var(--accent)' }
                                : { background: 'rgb(var(--surface))', color: 'rgb(var(--fg))', borderColor: 'rgb(var(--border))' }}
                            >
                              +{formatDuration(a.minutes)} · {formatCurrency(a.price)}
                            </button>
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
                <h2 className="italic font-extrabold text-2xl leading-tight" style={{ color: 'rgb(var(--fg))' }}>Quase lá! Quem vai jogar?</h2>
                <p className="text-sm mt-2" style={{ color: 'rgb(var(--fg-muted))' }}>A arena usa esses dados para identificar sua reserva e falar com você se precisar.</p>
              </div>

              <div className="rounded-xl p-5 sm:p-7 flex flex-col gap-5" style={CARD_STYLE}>
                <Field id="pb-name" label="Nome completo" required error={formErrors.name}>
                  <input
                    id="pb-name"
                    value={name}
                    onChange={(e) => { setName(e.target.value); setFormErrors((prev) => ({ ...prev, name: undefined })) }}
                    onBlur={(e) => setName(formatPersonName(e.target.value))}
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
                      <span className="flex items-center px-3.5 text-sm font-semibold" style={{ color: 'rgb(var(--fg-muted))', borderRight: '1px solid rgb(var(--border))' }}>+55</span>
                      <input
                        id="pb-phone"
                        value={phone}
                        onChange={(e) => { setPhone(formatPhone(e.target.value)); setFormErrors((prev) => ({ ...prev, phone: undefined })) }}
                        placeholder="(11) 99999-9999"
                        inputMode="tel"
                        type="tel"
                        autoComplete="tel-national"
                        className="flex-1 min-w-0 bg-transparent px-3.5 text-base outline-none"
                        style={{ color: 'rgb(var(--fg))' }}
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
                  <span className="text-xs leading-relaxed" style={{ color: 'rgb(var(--fg-muted))' }}>
                    Li e concordo com a{' '}
                    <Link to="/privacidade" target="_blank" className="font-semibold underline hover:opacity-80" style={{ color: 'rgb(var(--fg))' }}>
                      Política de Privacidade
                    </Link>{' '}
                    e autorizo o uso dos meus dados para finalizar este agendamento, conforme a LGPD (Lei nº 13.709/2018).
                  </span>
                </label>
              </div>
            </section>

            {/* Resumo em formato de ingresso */}
            <aside aria-label="Resumo da reserva" className="order-1 lg:order-2 lg:sticky lg:top-6 rounded-xl overflow-hidden" style={CARD_STYLE}>
              <TicketHead court={selectedCourt} onChange={() => setStep('booking')} />

              <div className="p-5 grid grid-cols-2 gap-3">
                <InfoTile icon={<CalendarDays size={14} />} label="Data" value={shortDateLabel(selectedDate)} sub={fullDateLabel(selectedDate)} />
                <InfoTile
                  icon={<Clock size={14} />}
                  label={blocksWithAddons.length > 1 ? 'Horários' : 'Horário'}
                  value={blocksWithAddons.length === 1 ? `${blocksWithAddons[0].startTime} – ${blocksWithAddons[0].endTime}` : `${blocksWithAddons.length} horários`}
                  sub={blocksWithAddons.length === 1
                    ? `${formatDuration(blockMinutes(blocksWithAddons[0]))} de jogo`
                    : `${formatDuration(selectedCourt.slotMinutes)} por horário`}
                />
              </div>

              <TicketDivider />

              <div className="p-5 flex flex-col gap-4">
                <div className="flex flex-col gap-2 text-sm">
                  {blocksWithAddons.map((s) => (
                    <div key={s.startTime} className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 tabular-nums" style={{ color: 'rgb(var(--fg-muted))' }}>
                        {s.premium && <Flame size={12} className="text-tone-amber-solid" />}
                        {s.startTime} – {s.endTime}
                        {s.promo && s.promoLabel && <span className="text-[10px] font-bold italic uppercase text-tone-green-fg">· {s.promoLabel}</span>}
                      </span>
                      <span className="tabular-nums font-medium" style={{ color: 'rgb(var(--fg))' }}>
                        {s.promo && s.basePrice > s.price && (
                          <span className="mr-1.5 text-xs line-through" style={{ color: 'rgb(var(--fg-muted))' }}>{formatCurrency(s.basePrice)}</span>
                        )}
                        {formatCurrency(s.price)}
                      </span>
                    </div>
                  ))}
                  {promoSavings > 0 && (
                    <div className="flex justify-between">
                      <span style={{ color: 'rgb(var(--fg-muted))' }}>Economia</span>
                      <span className="font-medium text-tone-green-fg tabular-nums">{formatCurrency(promoSavings)}</span>
                    </div>
                  )}
                  {coupon && (
                    <div className="flex justify-between">
                      <span style={{ color: 'rgb(var(--fg-muted))' }}>Cupom {coupon.code} ({coupon.discountPercent}%)</span>
                      <span className="font-medium text-tone-green-fg tabular-nums">− {formatCurrency(couponDiscount)}</span>
                    </div>
                  )}
                </div>

                {/* Cupom de desconto — recolhido até o cliente pedir */}
                {totalPrice > 0 && (
                  coupon ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-tone-green-bg px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="font-mono font-bold tracking-wide text-tone-green-fg">{coupon.code}</p>
                        <p className="text-xs text-tone-green-fg">
                          {coupon.discountPercent}% de desconto · você economiza {formatCurrency(couponDiscount)}
                        </p>
                      </div>
                      <button type="button" onClick={clearCoupon} className="h-11 px-1 text-xs font-semibold hover:text-tone-red-solid" style={{ color: 'rgb(var(--fg-muted))' }}>
                        Remover
                      </button>
                    </div>
                  ) : !couponOpen && !couponInput ? (
                    <button
                      type="button"
                      aria-expanded="false"
                      onClick={() => setCouponOpen(true)}
                      className="self-start flex items-center gap-2 h-11 text-sm font-semibold hover:opacity-80"
                      style={{ color: 'rgb(var(--fg))' }}
                    >
                      <Tag size={16} style={{ color: 'var(--accent)' }} />
                      <span className="underline underline-offset-4 decoration-[color:var(--accent)]">Tenho um cupom de desconto</span>
                    </button>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <label htmlFor="pb-coupon" className="text-sm font-semibold" style={{ color: 'rgb(var(--fg))' }}>Cupom de desconto</label>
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
                          style={{ border: '1px solid var(--accent)', color: 'rgb(var(--fg))' }}
                        >
                          {couponChecking && <Spinner size="sm" />}
                          Aplicar
                        </button>
                      </div>
                      {couponError && <p className="text-xs text-tone-red-fg">{couponError}</p>}
                    </div>
                  )
                )}

                {totalPrice > 0 && (
                  <div className="flex items-end justify-between gap-3 pt-4" style={{ borderTop: '1px solid rgb(var(--border))' }}>
                    <span className="text-base font-semibold pb-1" style={{ color: 'rgb(var(--fg-muted))' }}>Total</span>
                    <span className="text-right">
                      {coupon && couponDiscount > 0 && (
                        <span className="block text-sm line-through tabular-nums" style={{ color: 'rgb(var(--fg-muted))' }}>{formatCurrency(totalPrice)}</span>
                      )}
                      <span className={`text-[40px] leading-none tabular-nums ${ACCENT_TEXT}`} style={DISPLAY}>{formatCurrency(totalWithCoupon)}</span>
                    </span>
                  </div>
                )}

                {tenant.payment && totalWithCoupon > 0 && (
                  <DepositSummary payment={tenant.payment} total={totalWithCoupon} />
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
              className="w-[60px] h-[60px] rounded-full flex items-center justify-center bg-tone-green-bg text-tone-green-fg"
            >
              <Check size={30} strokeWidth={3} />
            </div>
            <div>
              <h2 className="italic font-black text-[28px] leading-tight mb-3" style={{ color: 'rgb(var(--fg))' }}>
                {confirmedTimes.length > 1 ? `${confirmedTimes.length} reservas confirmadas!` : 'Reserva confirmada!'}
              </h2>
              <p className="text-sm max-w-sm mx-auto" style={{ color: 'rgb(var(--fg-muted))' }}>
                {paidAmount !== null
                  ? `Seu horário está reservado. Pagamento via Pix de ${formatCurrency(paidAmount)} informado — a arena confere no extrato.`
                  : 'Seu horário foi reservado com sucesso. Em breve entraremos em contato para confirmar.'}
              </p>
            </div>
            {selectedCourt && (
              <div className="rounded-xl w-full text-left overflow-hidden" style={CARD_STYLE}>
                <div className="flex items-center gap-3 p-5" style={{ borderBottom: '1px solid rgb(var(--border))' }}>
                  <ArenaLogo tenant={tenant} size={44} />
                  <div className="min-w-0">
                    <p className="text-xl leading-none" style={{ ...DISPLAY, color: 'rgb(var(--fg))' }}>{selectedCourt.name}</p>
                    <p className="text-xs mt-1 truncate" style={{ color: 'rgb(var(--fg-muted))' }}>{[tenant.name, tenant.address].filter(Boolean).join(' · ')}</p>
                  </div>
                </div>
                <div className="p-5 grid grid-cols-2 gap-4">
                  <SummaryItem label="Data" value={shortDateLabel(selectedDate)} big />
                  <SummaryItem label="Nome" value={name} />
                  <div className="col-span-2">
                    <SummaryItem label={confirmedTimes.length > 1 ? 'Horários confirmados' : 'Horário'} value={confirmedTimes.join(', ')} big />
                  </div>
                  {failedTimes.length > 0 && (
                    <div className="col-span-2 rounded-xl px-3 py-2 bg-tone-red-bg">
                      <p className="text-xs font-semibold text-tone-red-fg">Não confirmados</p>
                      <p className="text-sm text-tone-red-fg">{failedTimes.join(', ')}</p>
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
                      style={{ border: '1px solid rgb(var(--border))', color: 'rgb(var(--fg))', background: 'rgb(var(--surface))' }}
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
                      style={{ border: '1px solid rgb(var(--border))', color: 'rgb(var(--fg))', background: 'rgb(var(--surface))' }}
                    >
                      <MessageCircle size={17} /> Falar com a arena
                    </a>
                  )}
                </div>
              )}
              <button type="button" onClick={resetAll} className="h-11 text-sm font-semibold hover:opacity-80" style={{ color: 'rgb(var(--fg))' }}>
                <span className="underline underline-offset-4 decoration-[color:var(--accent)]">Fazer outra reserva</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Footer LGPD */}
      <footer className={`py-5 text-center space-y-1 ${showBookingBar || showFormBar ? 'pb-32 lg:pb-5' : ''}`} style={{ borderTop: '1px solid rgb(var(--border))' }}>
        <p className="text-xs" style={{ color: 'rgb(var(--fg-muted))' }}>Powered by <span className="font-semibold">ArenaHub</span> · MK Sistemas</p>
        <p className="text-xs space-x-2" style={{ color: 'rgb(var(--fg-muted))' }}>
          <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className="hover:opacity-80 underline transition-opacity">Política de Privacidade</Link>
          <span>·</span>
          <Link to="/termos" target="_blank" rel="noopener noreferrer" className="hover:opacity-80 underline transition-opacity">Termos de Uso</Link>
        </p>
      </footer>

      {/* Barra fixa — etapa de horários: resumo + continuar */}
      {showBookingBar && (
        <BottomBar>
          <div className="flex-1 min-w-0">
            <p className="text-xs truncate" style={{ color: 'rgb(var(--fg-muted))' }}>
              {shortDateLabel(selectedDate)} ·{' '}
              {blocksWithAddons.length === 1
                ? `${blocksWithAddons[0].startTime} – ${blocksWithAddons[0].endTime}`
                : `${blocksWithAddons.length} horários (${blocksWithAddons.map((s) => `${s.startTime}–${s.endTime}`).join(', ')})`}
            </p>
            <p className="text-[22px] min-[400px]:text-[26px] leading-tight tabular-nums" style={{ ...DISPLAY, color: 'rgb(var(--fg))' }}>{formatCurrency(totalPrice)}</p>
          </div>
          <PrimaryButton onClick={() => setStep('form')} className="h-[52px] px-5 min-[400px]:px-6 text-base">
            Continuar <ArrowRight size={18} />
          </PrimaryButton>
        </BottomBar>
      )}

      {checkout && slug && (
        <PixCheckoutModal
          slug={slug}
          checkout={checkout}
          onConfirmed={(result) => {
            setPaidAmount(checkout.pix.amount)
            setCheckout(null)
            showBookingResult(result)
          }}
          onClose={() => setCheckout(null)}
        />
      )}

      {/* Barra fixa — etapa de dados, só no celular (no desktop o botão fica no resumo) */}
      {showFormBar && (
        <BottomBar className="lg:hidden">
          <div className="flex-1 min-w-0">
            <p className="text-xs" style={{ color: 'rgb(var(--fg-muted))' }}>
              {!canSubmit
                ? 'Preencha nome, WhatsApp e aceite a política'
                : paymentActive && tenant.payment && tenant.payment.depositPercent < 100
                  ? `Valor da reserva (${tenant.payment.depositPercent}%)`
                  : paymentActive ? 'Valor da reserva' : 'Total'}
            </p>
            <p className={`text-[22px] min-[400px]:text-[26px] leading-tight tabular-nums ${ACCENT_TEXT}`} style={DISPLAY}>{formatCurrency(reservationAmount)}</p>
          </div>
          <PrimaryButton onClick={handleSubmit} disabled={!canSubmit} loading={submitting} className="h-[52px] px-4 min-[400px]:px-5 text-base">
            {submitLabel}
          </PrimaryButton>
        </BottomBar>
      )}
    </div>
  )
}

// Totais em destaque usam a cor de texto padrão (contraste garantido em qualquer cor de arena).
const ACCENT_TEXT = 'text-fg'
const INPUT_CLASS = 'w-full h-[52px] rounded-xl px-4 text-base outline-none focus:ring-2 focus:ring-[color:var(--accent)]'
const SECONDARY_BUTTON = 'h-[50px] rounded-[10px] text-sm font-semibold italic flex items-center justify-center gap-2 hover:border-[color:var(--accent)]'

function inputStyle(hasError: boolean): CSSProperties {
  return {
    background: 'rgb(var(--background))',
    color: 'rgb(var(--fg))',
    border: `1px solid ${hasError ? 'rgb(var(--tone-red-solid))' : 'rgb(var(--border))'}`,
  }
}

// ─── Cabeçalho da arena ─────────────────────────────────────────────────────
// Capa com foto (da primeira quadra com foto, ou foto padrão) + gradiente, logo,
// nome, endereço e botões de WhatsApp / Como chegar (só se preenchidos na Landing).
function ArenaHeader({ tenant, courts }: { tenant: TenantInfo; courts: PublicCourt[] }) {
  const withPhoto = courts.find((c) => c.photos?.[0] || c.imageUrl)
  const cover = withPhoto?.photos?.[0] ? publicCourtPhotoUrl(withPhoto.photos[0].id) : withPhoto?.imageUrl ?? '/sport/volei-de-areia.jpg'
  const heroBtn = 'shrink-0 flex items-center justify-center gap-2 h-10 px-3.5 rounded-lg border border-white/35 bg-white/15 text-sm font-semibold italic text-white hover:bg-white/25 transition-colors'
  return (
    <header className="relative overflow-hidden bg-rail text-white min-h-[200px] sm:min-h-[230px] flex">
      <img src={cover} alt="" className="absolute inset-0 w-full h-full object-cover opacity-60" />
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-rail/90 to-rail/10" />
      <div className="relative max-w-5xl w-full mx-auto px-4 py-6 flex items-end gap-4 flex-wrap">
        <ArenaLogo tenant={tenant} size={64} shadow />
        <div className="flex-1 min-w-[220px]">
          <h1 className="italic font-black leading-[1.05] tracking-[-0.02em] break-words" style={{ fontSize: 'clamp(1.6rem, 5vw, 2.1rem)' }}>{tenant.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-white/85">
            {tenant.address && (
              <span className="flex items-center gap-1.5 min-w-0"><MapPin size={13} className="shrink-0" /><span className="truncate">{tenant.address}</span></span>
            )}
            <span className="flex items-center gap-1.5"><CalendarDays size={13} className="shrink-0" />Agendamento online</span>
          </div>
        </div>
        <div className="flex gap-2">
          {tenant.whatsapp && (
            <a href={whatsappLink(tenant.whatsapp)} target="_blank" rel="noopener noreferrer" aria-label="Falar com a arena no WhatsApp" className={heroBtn}>
              <MessageCircle size={15} /> WhatsApp
            </a>
          )}
          {tenant.address && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(tenant.address)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={heroBtn}
            >
              <Navigation size={15} /> Como chegar
            </a>
          )}
        </div>
      </div>
    </header>
  )
}

function ArenaLogo({ tenant, size, shadow }: { tenant: TenantInfo; size: number; shadow?: boolean }) {
  const box: CSSProperties = { width: size, height: size, boxShadow: shadow ? '0 10px 28px rgba(0,0,0,0.35)' : undefined }
  if (tenant.logoId) {
    return (
      <span className="shrink-0 rounded-[10px] bg-white overflow-hidden flex items-center justify-center" style={box}>
        <img src={publicLogoUrl(tenant.logoId)} alt={tenant.name} className="w-full h-full object-cover" />
      </span>
    )
  }
  return (
    <span className="shrink-0 rounded-[10px] flex items-center justify-center" style={{ ...box, background: 'var(--accent)', color: 'var(--accent-fg)' }}>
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
            {i > 0 && <span aria-hidden="true" className="flex-1 h-0.5 rounded-full" style={{ background: i <= current ? 'var(--accent)' : 'rgb(var(--border))' }} />}
            <span className="flex items-center gap-2 whitespace-nowrap" style={{ color: active ? 'rgb(var(--fg))' : 'rgb(var(--fg-muted))' }}>
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
                style={
                  done ? { background: 'var(--accent)', color: 'var(--accent-fg)' }
                  : active ? { border: '2px solid var(--accent)', color: 'var(--accent)', boxShadow: `0 0 0 4px ${mix(18)}` }
                  : { border: '2px solid rgb(var(--border))' }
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
        <h2 className="italic font-extrabold text-base leading-none" style={{ color: 'rgb(var(--fg))' }}>{title}</h2>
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
        style={{ border: '1px dashed rgb(var(--border))', color: 'rgb(var(--fg-muted))' }}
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
        style={{ border: `1px dashed ${mix(55)}`, background: mix(8), color: 'rgb(var(--fg-muted))' }}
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
        {/* Selecionado: início e fim lado a lado (ex.: 22:00 – 23:00), preço embaixo.
            O check vai pro canto pra sobrar largura pro intervalo no celular. */}
        <span
          className="absolute -top-2 left-1.5 flex items-center justify-center w-5 h-5 rounded-full"
          style={{ background: 'var(--accent-fg)', color: 'var(--accent)' }}
          aria-hidden="true"
        >
          <Check size={12} strokeWidth={3.5} />
        </span>
        <span
          className="whitespace-nowrap text-[clamp(13px,3.9vw,17px)] leading-none tabular-nums"
          style={DISPLAY}
          aria-label={`${slot.startTime} às ${slot.endTime}`}
        >
          {slot.startTime} – {slot.endTime}
        </span>
        {displayPrice > 0 && (
          <span className="text-[11px] font-semibold mt-1.5 opacity-90 tabular-nums">{formatCurrency(displayPrice)}</span>
        )}
        {promoLabel && <span className="absolute -top-2 right-1.5 max-w-[72%] truncate text-[9px] font-bold uppercase text-white bg-tone-green-solid px-1.5 py-0.5 rounded-full italic">{promoLabel}</span>}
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
        premium ? 'bg-tone-amber-bg border border-tone-amber-solid' : ''
      }`}
      style={!premium ? { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', color: 'rgb(var(--fg))' } : { color: 'rgb(var(--fg))' }}
    >
      <span className="flex items-center gap-1 text-[19px] leading-none tabular-nums" style={DISPLAY}>
        {premium && <Flame size={13} className="text-tone-amber-solid" />}{slot.startTime}
      </span>
      {displayPrice > 0 && (
        <span className="text-[11px] mt-1 tabular-nums px-1 text-center leading-tight">
          {promoLabel && <span className="line-through mr-1" style={{ color: 'rgb(var(--fg-muted))' }}>{formatCurrency(Number(slot.basePrice ?? slot.price))}</span>}
          <span className={promoLabel ? 'font-bold text-tone-green-fg' : ''} style={!promoLabel ? { color: 'rgb(var(--fg-muted))' } : undefined}>{formatCurrency(displayPrice)}</span>
        </span>
      )}
      {promoLabel && <span className="absolute -top-2 right-1.5 max-w-[90%] truncate text-[9px] font-bold uppercase text-white bg-tone-green-solid px-1.5 py-0.5 rounded-full italic">{promoLabel}</span>}
      {premium && !promoLabel && <span className="absolute -top-2 right-1.5 text-[9px] font-bold uppercase italic bg-tone-amber-bg text-tone-amber-fg px-1.5 py-0.5 rounded-full">Nobre</span>}
    </button>
  )
}

// ─── Resumo (ingresso) ──────────────────────────────────────────────────────
function TicketHead({ court, onChange }: { court: PublicCourt; onChange: () => void }) {
  const cover = court.photos?.[0] ? publicCourtPhotoUrl(court.photos[0].id) : court.imageUrl
  return (
    <div className="relative h-[120px] overflow-hidden flex items-end p-5" style={{ background: 'rgb(var(--rail))' }}>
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
          <p className="text-[24px] leading-[1.05] line-clamp-2" style={DISPLAY}>{court.name}</p>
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
    <div className="rounded-[10px] px-3 sm:px-4 py-3 flex flex-col gap-1 min-w-0" style={{ background: 'rgb(var(--background))' }}>
      <span className="flex items-center gap-1.5 text-xs" style={{ color: 'rgb(var(--fg-muted))' }}>{icon}{label}</span>
      <span className="text-[17px] min-[400px]:text-[19px] sm:text-[21px] leading-tight tabular-nums whitespace-nowrap" style={{ ...DISPLAY, color: 'rgb(var(--fg))' }}>{value}</span>
      <span className="text-xs" style={{ color: 'rgb(var(--fg-muted))' }}>{sub}</span>
    </div>
  )
}

/** Linha picotada com os "furos" laterais do ingresso. */
function TicketDivider() {
  return (
    <div aria-hidden="true" className="relative mx-5 border-t-2 border-dashed" style={{ borderColor: 'rgb(var(--border))' }}>
      <span className="absolute -left-[32px] -top-[12px] w-[22px] h-[22px] rounded-full" style={{ background: 'rgb(var(--background))' }} />
      <span className="absolute -right-[32px] -top-[12px] w-[22px] h-[22px] rounded-full" style={{ background: 'rgb(var(--background))' }} />
    </div>
  )
}

function SummaryItem({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs" style={{ color: 'rgb(var(--fg-muted))' }}>{label}</p>
      <p className={big ? 'text-[22px] leading-tight tabular-nums' : 'text-sm font-semibold mt-0.5 truncate'} style={big ? { ...DISPLAY, color: 'rgb(var(--fg))' } : { color: 'rgb(var(--fg))' }}>{value}</p>
    </div>
  )
}

// ─── Formulário ────────────────────────────────────────────────────────────
function Field({ id, label, required, hint, error, children }: { id: string; label: string; required?: boolean; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <label htmlFor={id} className="text-sm font-semibold" style={{ color: 'rgb(var(--fg))' }}>
        {label}
        {required && <span style={{ color: 'var(--accent)' }}> *</span>}
        {hint && <span className="font-normal" style={{ color: 'rgb(var(--fg-muted))' }}> {hint}</span>}
      </label>
      {children}
      {error && <p className="text-xs text-tone-red-fg">{error}</p>}
    </div>
  )
}

function SubmitHint() {
  return <p className="text-xs text-center" style={{ color: 'rgb(var(--fg-muted))' }}>Preencha nome, WhatsApp e aceite a Política de Privacidade para confirmar.</p>
}

function PrimaryButton({
  onClick, disabled, loading, className = '', children,
}: { onClick: () => void; disabled?: boolean; loading?: boolean; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={`shrink-0 rounded-[10px] font-bold italic flex items-center justify-center gap-2 transition-transform active:scale-[0.98] hover:brightness-95 disabled:cursor-not-allowed disabled:active:scale-100 ${className}`}
      style={
        disabled && !loading
          ? { background: 'rgb(var(--border))', color: 'rgb(var(--fg-muted))' }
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
      style={{ background: 'rgb(var(--surface))', borderTop: '1px solid rgb(var(--border))', boxShadow: '0 -12px 30px rgba(0,0,0,0.18)' }}
    >
      <div className="max-w-xl mx-auto flex items-center gap-3 sm:gap-4">{children}</div>
    </div>
  )
}

// Promoções que valem na data — o que o cliente ganha, em uma linha cada.
function PromotionsBanner({ promotions }: { promotions: PublicPromotion[] }) {
  if (promotions.length === 0) return null

  const benefit = (p: PublicPromotion) => {
    if (p.type === 'DISCOUNT') return `${p.discountPercent}% de desconto`
    if (p.type === 'BUNDLE') return `Combo por ${formatCurrency(Number(p.bundlePrice ?? 0))}`
    return `Compre ${p.buyQuantity} leve ${p.getQuantity}`
  }

  return (
    <div className="rounded-xl bg-tone-amber-bg p-4 flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-sm font-bold italic text-tone-amber-fg">
        <Tag size={14} /> Promoções do dia
      </p>
      {promotions.map((p) => (
        <div key={p.id} className="text-sm text-tone-amber-fg">
          <span className="font-semibold">{p.name}</span> — {benefit(p)}
          {p.startTime && p.endTime && <span className="text-tone-amber-fg"> · {p.startTime} às {p.endTime}</span>}
          {p.items.length > 0 && (
            <span className="block text-xs text-tone-amber-fg">
              {p.items.map((i) => i.name).filter(Boolean).join(', ')}
            </span>
          )}
          {p.description && <span className="block text-xs text-tone-amber-fg">{p.description}</span>}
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
            className="snap-start shrink-0 w-[168px] flex items-center gap-2.5 rounded-[10px] p-2 pr-3 text-left transition-colors"
            style={
              selected
                ? { border: '2px solid var(--accent)', background: mix(12), color: 'rgb(var(--fg))' }
                : { border: '1px solid rgb(var(--border))', background: 'rgb(var(--surface))', color: 'rgb(var(--fg))' }
            }
          >
            <span className="shrink-0 w-11 h-11 rounded-xl overflow-hidden" style={{ background: 'rgb(var(--surface-hover))' }}>
              {thumb ? (
                <img src={thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
              ) : (
                <span className="flex w-full h-full items-center justify-center">
                  <MapPin size={16} style={{ color: 'rgb(var(--fg-muted))' }} />
                </span>
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight line-clamp-2">{court.name}</span>
              {Number(court.pricePerSlot) > 0 && (
                <span className="block text-xs mt-0.5" style={{ color: 'rgb(var(--fg-muted))' }}>
                  {formatCurrency(Number(court.pricePerSlot))} / {formatDuration(court.slotMinutes)}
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
      {info && <p className="text-sm -mt-1" style={{ color: 'rgb(var(--fg-muted))' }}>{info}</p>}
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
    return <img src={court.imageUrl} alt={court.name} className="w-full h-44 object-cover rounded-xl" style={{ background: 'rgb(var(--surface-hover))', boxShadow: 'var(--shadow)' }} />
  }

  const activePhoto = photos[Math.min(active, photos.length - 1)]

  return (
    <div className="flex flex-col gap-2">
      <img
        src={publicCourtPhotoUrl(activePhoto.id)}
        alt={court.name}
        loading="lazy"
        className="w-full h-44 object-cover rounded-xl"
        style={{ background: 'rgb(var(--surface-hover))', boxShadow: 'var(--shadow)' }}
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
          style={{ color: 'rgb(var(--fg))' }}
        >
          <ChevronLeft size={20} />
        </button>
        <p className="text-sm font-semibold" style={{ color: 'rgb(var(--fg))' }}>{monthLabel}</p>
        <button
          type="button"
          aria-label="Próxima semana"
          onClick={() => shiftWeek(1)}
          className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center"
          style={{ color: 'rgb(var(--fg))' }}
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
              className="h-[72px] flex flex-col items-center justify-center gap-1 rounded-[10px] transition-colors disabled:cursor-not-allowed disabled:opacity-35"
              style={
                selected
                  ? { background: 'var(--accent)', color: 'var(--accent-fg)', boxShadow: `0 8px 20px ${mix(30)}` }
                  : { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', color: 'rgb(var(--fg))' }
              }
            >
              <span className="text-[10px] font-bold italic uppercase tracking-wide" style={!selected ? { color: 'rgb(var(--fg-muted))' } : undefined}>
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
