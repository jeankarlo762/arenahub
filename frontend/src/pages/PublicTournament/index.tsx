import { MTLogo } from '../../components/ui/MTLogo'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Trophy, CalendarDays, MapPin, Users, Gift, Plus, X, CheckCircle, Ticket } from 'lucide-react'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { publicApi } from '../../api/public.api'
import { formatPhone, formatCurrency } from '../../utils/format'

// Inscrição em torneio pelo link público. O formulário segue a modalidade
// (individual, dupla ou equipe); sem pagamento online — paga na arena.

type MatchType = 'INDIVIDUAL' | 'DOUBLES' | 'TEAM'

interface PublicTournament {
  id: string
  arena: string
  name: string
  description: string | null
  sport: string
  startDate: string
  endDate: string
  matchType: MatchType
  maxTeams: number
  spotsLeft: number
  entryFee: number | null
  prizeInfo: string | null
  imageUrl: string | null
  courtName: string | null
  open: boolean
  status: string
}

interface CouponPreview { code: string; discount: number; totalAfter: number }
interface SignupResult { name: string; fee: number | null; discount: number; total: number }

const inputClass =
  'w-full h-11 rounded-xl border border-border px-3 text-sm bg-surface text-fg outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30'

function br(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

function apiMessage(err: unknown): string | undefined {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message
}

const UNIT_LABEL: Record<MatchType, { one: string; many: string }> = {
  INDIVIDUAL: { one: 'vaga', many: 'vagas' },
  DOUBLES: { one: 'dupla', many: 'duplas' },
  TEAM: { one: 'equipe', many: 'equipes' },
}

export default function PublicTournamentPage() {
  const { slug, id } = useParams<{ slug: string; id: string }>()
  const [data, setData] = useState<PublicTournament | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [teamName, setTeamName] = useState('')
  const [partner, setPartner] = useState('')
  const [players, setPlayers] = useState<string[]>(['', ''])
  const [couponInput, setCouponInput] = useState('')
  const [coupon, setCoupon] = useState<CouponPreview | null>(null)
  const [checkingCoupon, setCheckingCoupon] = useState(false)
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState<SignupResult | null>(null)

  const load = useCallback(async (silent = false) => {
    try {
      const res = await publicApi.get<PublicTournament>(`/public/tournament/${slug}/${id}`)
      setData(res.data)
    } catch {
      if (silent) return
      setNotFound(true)
    } finally {
      setLoading(false)
    }
  }, [slug, id])

  useEffect(() => { load() }, [load])
  useLiveRefresh(() => load(true), { interval: 20_000 })

  useEffect(() => {
    if (data) document.title = `${data.name} · Inscrição`
  }, [data])

  async function applyCoupon() {
    if (!couponInput.trim()) return
    setCheckingCoupon(true)
    try {
      const res = await publicApi.post<CouponPreview>(`/public/tournament/${slug}/${id}/coupon`, { code: couponInput.trim() })
      setCoupon(res.data)
      toast.success('Cupom aplicado')
    } catch (err) {
      setCoupon(null)
      toast.error(apiMessage(err) ?? 'Cupom inválido')
    } finally {
      setCheckingCoupon(false)
    }
  }

  async function submit() {
    if (!data) return
    const digits = contactPhone.replace(/\D/g, '').length
    if (!contactName.trim()) { toast.error('Informe seu nome'); return }
    if (digits < 10) { toast.error('Informe seu WhatsApp com DDD'); return }

    let list: string[]
    if (data.matchType === 'INDIVIDUAL') list = [contactName.trim()]
    else if (data.matchType === 'DOUBLES') {
      if (!partner.trim()) { toast.error('Informe o nome do seu parceiro(a)'); return }
      list = [contactName.trim(), partner.trim()]
    } else {
      if (!teamName.trim()) { toast.error('Informe o nome da equipe'); return }
      list = players.map((p) => p.trim()).filter(Boolean)
      if (list.length === 0) { toast.error('Informe os jogadores da equipe'); return }
    }

    setSending(true)
    try {
      const res = await publicApi.post<SignupResult>(`/public/tournament/${slug}/${id}/signup`, {
        teamName: data.matchType === 'TEAM' ? teamName.trim() : undefined,
        players: list,
        contactName: contactName.trim(),
        contactPhone,
        couponCode: coupon?.code,
      })
      setDone(res.data)
    } catch (err) {
      toast.error(apiMessage(err) ?? 'Não foi possível fazer a inscrição')
      load()
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-background flex items-center justify-center"><Spinner className="text-link" /></div>
  }

  if (notFound || !data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-sm text-center bg-surface border border-border rounded-2xl p-6 shadow-card">
          <Trophy size={28} className="mx-auto text-fg-muted" />
          <p className="font-semibold text-fg mt-3">Inscrições indisponíveis</p>
          <p className="text-sm text-fg-muted mt-1">Este link de inscrição não existe ou foi desativado pela arena.</p>
        </div>
      </div>
    )
  }

  const unit = UNIT_LABEL[data.matchType]
  const fee = data.entryFee ?? 0
  const total = coupon ? coupon.totalAfter : fee

  return (
    <div className="min-h-screen bg-background px-4 py-6 sm:py-10">
      <div className="max-w-xl mx-auto flex flex-col gap-4">
        {/* Cabeçalho */}
        <section className="rounded-[20px] border border-border bg-surface text-fg overflow-hidden">
          {data.imageUrl && <img src={data.imageUrl} alt="" className="w-full max-h-56 object-cover" />}
          <div className="p-5 sm:p-6">
            <span className="inline-flex rounded-full bg-primary-soft text-primary-soft-fg text-[11px] font-medium px-3 py-1">{data.arena} · {data.sport}</span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-[1.05] mt-3">{data.name}</h1>
            {data.description && <p className="text-sm text-fg mt-2 whitespace-pre-line">{data.description}</p>}
          </div>
        </section>

        <div className="grid grid-cols-2 gap-3">
          <Info icon={<CalendarDays size={15} />} label="Data">
            {data.startDate === data.endDate ? br(data.startDate) : `${br(data.startDate)} a ${br(data.endDate)}`}
          </Info>
          <Info icon={<Users size={15} />} label="Vagas">
            {data.spotsLeft > 0 ? `${data.spotsLeft} ${data.spotsLeft === 1 ? unit.one : unit.many} de ${data.maxTeams}` : 'Esgotado'}
          </Info>
          {data.courtName && <Info icon={<MapPin size={15} />} label="Local">{data.courtName}</Info>}
          <Info icon={<Ticket size={15} />} label="Inscrição">{fee > 0 ? `${formatCurrency(fee)} (na arena)` : 'Gratuita'}</Info>
          {data.prizeInfo && <div className="col-span-2"><Info icon={<Gift size={15} />} label="Premiação">{data.prizeInfo}</Info></div>}
        </div>

        {done ? (
          <div className="rounded-[20px] border border-border bg-surface p-6 text-center shadow-card">
            <CheckCircle size={36} className="mx-auto text-tone-green-fg" />
            <p className="text-lg font-semibold text-fg mt-3">Inscrição confirmada!</p>
            <p className="text-sm text-fg-muted mt-1"><strong className="text-fg">{done.name}</strong> está inscrito(a) no {data.name}.</p>
            {done.fee !== null && (
              <p className="text-sm text-fg mt-3">
                Valor a pagar na arena: <strong>{formatCurrency(done.total)}</strong>
                {done.discount > 0 && <span className="text-fg-muted"> (desconto de {formatCurrency(done.discount)})</span>}
              </p>
            )}
          </div>
        ) : !data.open ? (
          <div className="rounded-[20px] border border-border bg-surface p-6 text-center">
            <p className="font-semibold text-fg">{data.spotsLeft === 0 ? 'Vagas esgotadas' : 'Inscrições fechadas'}</p>
            <p className="text-sm text-fg-muted mt-1">Fale com a arena para mais informações.</p>
          </div>
        ) : (
          <div className="rounded-[20px] border border-border bg-surface p-5 flex flex-col gap-4 shadow-card">
            <p className="font-semibold text-fg">
              {data.matchType === 'INDIVIDUAL' ? 'Sua inscrição' : data.matchType === 'DOUBLES' ? 'Inscrição da dupla' : 'Inscrição da equipe'}
            </p>

            {data.matchType === 'TEAM' && (
              <Field label="Nome da equipe">
                <input value={teamName} onChange={(e) => setTeamName(e.target.value)} className={inputClass} maxLength={80} />
              </Field>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={data.matchType === 'TEAM' ? 'Responsável' : 'Seu nome'}>
                <input value={contactName} onChange={(e) => setContactName(e.target.value)} className={inputClass} maxLength={100} />
              </Field>
              <Field label="Seu WhatsApp">
                <input value={contactPhone} inputMode="tel" placeholder="(11) 99999-9999"
                  onChange={(e) => setContactPhone(formatPhone(e.target.value))} className={inputClass} />
              </Field>
            </div>

            {data.matchType === 'DOUBLES' && (
              <Field label="Nome do parceiro(a)">
                <input value={partner} onChange={(e) => setPartner(e.target.value)} className={inputClass} maxLength={100} />
              </Field>
            )}

            {data.matchType === 'TEAM' && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-fg-muted">Jogadores</span>
                {players.map((p, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      value={p} placeholder={`Jogador ${i + 1}`} maxLength={100}
                      onChange={(e) => setPlayers((prev) => prev.map((x, idx) => (idx === i ? e.target.value : x)))}
                      className={inputClass}
                    />
                    {players.length > 1 && (
                      <button type="button" aria-label="Remover jogador"
                        onClick={() => setPlayers((prev) => prev.filter((_, idx) => idx !== i))}
                        className="w-11 h-11 shrink-0 rounded-xl border border-border flex items-center justify-center text-fg-muted">
                        <X size={16} />
                      </button>
                    )}
                  </div>
                ))}
                {players.length < 30 && (
                  <button type="button" onClick={() => setPlayers((prev) => [...prev, ''])}
                    className="self-start inline-flex items-center gap-1.5 text-sm font-semibold text-link">
                    <Plus size={15} /> Adicionar jogador
                  </button>
                )}
              </div>
            )}

            {fee > 0 && (
              <Field label="Cupom de desconto (opcional)">
                <div className="flex gap-2">
                  <input
                    value={couponInput} placeholder="CÓDIGO" maxLength={30}
                    onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCoupon(null) }}
                    className={`${inputClass} font-mono uppercase`}
                  />
                  <Button variant="secondary" size="lg" onClick={applyCoupon} loading={checkingCoupon} disabled={!couponInput.trim()}>
                    Aplicar
                  </Button>
                </div>
              </Field>
            )}

            <div className="flex items-center justify-between gap-3 flex-wrap border-t border-border pt-4">
              <div className="text-sm text-fg">
                {fee > 0 ? (
                  <>
                    Total: <strong>{formatCurrency(total)}</strong>
                    {coupon && <span className="text-tone-green-fg"> (−{formatCurrency(coupon.discount)})</span>}
                    <p className="text-xs text-fg-muted">Pago na arena</p>
                  </>
                ) : (
                  <span className="text-fg-muted">Inscrição gratuita</span>
                )}
              </div>
              <Button size="lg" onClick={submit} loading={sending}>Confirmar inscrição</Button>
            </div>
          </div>
        )}

        <p className="flex items-center justify-center gap-2 text-xs text-fg-muted">Torneios por <MTLogo size="xs" /></p>
      </div>
    </div>
  )
}

function Info({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="rounded-[20px] border border-border bg-surface p-3.5">
      <p className="text-[11px] text-fg-muted flex items-center gap-1.5">{icon} {label}</p>
      <p className="text-sm font-semibold text-fg mt-1 whitespace-pre-line">{children}</p>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-fg-muted">
      {label}
      {children}
    </label>
  )
}
