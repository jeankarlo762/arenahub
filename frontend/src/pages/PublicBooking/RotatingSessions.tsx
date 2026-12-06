import { useState, type CSSProperties } from 'react'
import { Users, Plus, X, Check } from 'lucide-react'
import toast from 'react-hot-toast'
import type { AvailabilitySlot } from '../../types/court'
import { joinRotating, type RotatingSignupResult } from '../../api/public.api'
import { formatPhone, formatCurrency, formatPersonName } from '../../utils/format'
import { PixPaymentCard } from './PixPaymentCard'

// Sessões rotativas no link público: a faixa inteira é um horário só, com
// valor por pessoa e limite de vagas. A pessoa se inscreve e pode levar
// amigos informando só o nome; lotou = Esgotado (sem lista de espera).

const mix = (pct: number) => `color-mix(in srgb, var(--accent) ${pct}%, transparent)`
const CARD: CSSProperties = { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', boxShadow: 'var(--shadow)' }
const INPUT: CSSProperties = { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', color: 'rgb(var(--fg))' }


function phoneDigits(v: string): number {
  return v.replace(/\D/g, '').length
}

interface Props {
  slug: string
  courtId: string
  date: string
  slots: AvailabilitySlot[]
  // Nome/telefone já digitados em outro passo da página, se houver.
  defaultName?: string
  defaultPhone?: string
  onJoined: () => void
}

export function RotatingSessions({ slug, courtId, date, slots, defaultName = '', defaultPhone = '', onJoined }: Props) {
  if (slots.length === 0) return null
  return (
    <div className="flex flex-col gap-3">
      {slots.map((slot) => (
        <RotatingCard
          key={slot.startTime}
          slug={slug}
          courtId={courtId}
          date={date}
          slot={slot}
          defaultName={defaultName}
          defaultPhone={defaultPhone}
          onJoined={onJoined}
        />
      ))}
    </div>
  )
}

function RotatingCard({
  slug, courtId, date, slot, defaultName, defaultPhone, onJoined,
}: { slug: string; courtId: string; date: string; slot: AvailabilitySlot; defaultName: string; defaultPhone: string; onJoined: () => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(defaultName)
  const [phone, setPhone] = useState(defaultPhone)
  const [friends, setFriends] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState<RotatingSignupResult | null>(null)

  const price = Number(slot.price)
  const soldOut = !slot.available
  const spotsLeft = slot.spotsLeft ?? null
  const people = 1 + friends.length
  const tooMany = spotsLeft !== null && people > spotsLeft

  async function submit() {
    if (!name.trim()) { toast.error('Informe seu nome'); return }
    if (phoneDigits(phone) < 10) { toast.error('Informe seu WhatsApp com DDD'); return }
    if (friends.some((f) => !f.trim())) { toast.error('Preencha o nome de cada amigo (ou remova)'); return }
    if (tooMany) { toast.error(`Restam só ${spotsLeft} vagas`); return }
    setSending(true)
    try {
      const result = await joinRotating(slug, {
        courtId, date, startTime: slot.startTime,
        customerName: name.trim(), customerPhone: phone, friends: friends.map((f) => f.trim()),
      })
      setDone(result)
      setOpen(false)
      setFriends([])
      onJoined()
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(msg ?? 'Não foi possível fazer a inscrição')
      onJoined()
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="rounded-xl overflow-hidden" style={{ ...CARD, ...(open ? { borderColor: 'var(--accent)' } : {}) }}>
      <div className="flex items-center gap-3 p-4">
        <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: mix(14), color: 'var(--accent)' }}>
          <Users size={20} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-extrabold italic leading-tight" style={{ color: 'rgb(var(--fg))' }}>
            Rotativo · {slot.startTime} às {slot.endTime}
          </p>
          <p className="text-xs mt-0.5" style={{ color: 'rgb(var(--fg-muted))' }}>
            {formatCurrency(price)} por pessoa
            {' · '}
            {soldOut
              ? 'Esgotado'
              : spotsLeft === null
                ? 'vagas livres'
                : `${spotsLeft} vaga${spotsLeft === 1 ? '' : 's'} de ${slot.capacity}`}
          </p>
        </div>
        {soldOut ? (
          <span className="text-xs font-bold italic px-3 py-1.5 rounded-full shrink-0" style={{ background: 'rgb(var(--surface-hover))', color: 'rgb(var(--fg-muted))' }}>
            Esgotado
          </span>
        ) : !open && (
          <button
            type="button"
            onClick={() => { setOpen(true); setDone(null) }}
            className="h-10 px-4 rounded-xl text-sm font-bold italic shrink-0"
            style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            Participar
          </button>
        )}
      </div>

      {done && (
        <div className="mx-4 mb-4 rounded-xl px-3 py-2.5 flex items-start gap-2 text-sm bg-tone-green-bg text-tone-green-fg">
          <Check size={16} className="shrink-0 mt-0.5" />
          <span>
            Inscrição confirmada: {done.people} {done.people === 1 ? 'vaga' : 'vagas'} · {formatCurrency(done.total)} no total
            ({formatCurrency(done.pricePerPerson)} por pessoa, {done.pix ? 'pague pelo Pix abaixo' : 'pago na arena'}).
          </span>
        </div>
      )}
      {done?.pix && (
        <div className="mx-4 mb-4">
          <PixPaymentCard pix={done.pix} />
        </div>
      )}

      {open && !soldOut && (
        <div className="px-4 pb-4 flex flex-col gap-3" style={{ borderTop: '1px solid rgb(var(--border))' }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'rgb(var(--fg-muted))' }}>
              Seu nome
              <input value={name} onChange={(e) => setName(e.target.value)} onBlur={(e) => setName(formatPersonName(e.target.value))} className="h-11 rounded-xl px-3 text-sm outline-none" style={INPUT} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'rgb(var(--fg-muted))' }}>
              Seu WhatsApp
              <input
                value={phone} inputMode="tel" placeholder="(11) 99999-9999"
                onChange={(e) => setPhone(formatPhone(e.target.value))}
                className="h-11 rounded-xl px-3 text-sm outline-none" style={INPUT}
              />
            </label>
          </div>

          {friends.map((f, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                value={f} placeholder={`Nome do amigo ${i + 1}`}
                onChange={(e) => setFriends((prev) => prev.map((x, idx) => (idx === i ? e.target.value : x)))}
                onBlur={(e) => setFriends((prev) => prev.map((x, idx) => (idx === i ? formatPersonName(e.target.value) : x)))}
                className="flex-1 min-w-0 h-11 rounded-xl px-3 text-sm outline-none" style={INPUT}
              />
              <button
                type="button" aria-label="Remover amigo"
                onClick={() => setFriends((prev) => prev.filter((_, idx) => idx !== i))}
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={INPUT}
              >
                <X size={16} />
              </button>
            </div>
          ))}

          <button
            type="button"
            disabled={spotsLeft !== null && people >= spotsLeft}
            onClick={() => setFriends((prev) => [...prev, ''])}
            className="self-start inline-flex items-center gap-1.5 text-sm font-semibold italic disabled:opacity-40"
            style={{ color: 'var(--accent)' }}
          >
            <Plus size={15} /> Levar um amigo
          </button>

          <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
            <p className="text-sm" style={{ color: 'rgb(var(--fg))' }}>
              {people} {people === 1 ? 'vaga' : 'vagas'} · <strong>{formatCurrency(price * people)}</strong>
              {tooMany && <span className="text-tone-red-fg"> — restam {spotsLeft}</span>}
            </p>
            <div className="flex gap-2">
              <button
                type="button" onClick={() => setOpen(false)}
                className="h-11 px-4 rounded-xl text-sm font-semibold" style={INPUT}
              >
                Cancelar
              </button>
              <button
                type="button" onClick={submit} disabled={sending || tooMany}
                className="h-11 px-5 rounded-xl text-sm font-bold italic disabled:opacity-50"
                style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                {sending ? 'Enviando…' : 'Confirmar inscrição'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
