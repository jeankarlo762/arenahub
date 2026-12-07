import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Link2, Copy, ExternalLink, Ticket, Plus, Trash2, AlertTriangle } from 'lucide-react'
import api from '../../api/axios'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import type { Tournament, TournamentCoupon } from '../../types/tournament'
import * as tournamentsApi from '../../api/tournaments.api'
import { formatCurrency } from '../../utils/format'
import { formatDate } from '../../utils/date'
import { errMsg, getFieldErrors } from '../../utils/apiError'
import { MoneyInput } from '../../components/ui/MoneyInput'

// Link de inscrição do torneio + cupons de desconto em R$ (válidos só no link).

const inputClass =
  'w-full h-9 rounded-lg border border-border px-2.5 text-sm bg-surface text-fg outline-none focus:border-primary-500'

function parseMoney(v: string): number | null {
  const t = v.trim().replace(/\./g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function TournamentSignupPanel({ tournament, canEdit }: { tournament: Tournament; canEdit: boolean }) {
  const [slug, setSlug] = useState<string | null | undefined>(undefined)
  const [coupons, setCoupons] = useState<TournamentCoupon[]>([])
  const [adding, setAdding] = useState(false)
  const [code, setCode] = useState('')
  const [amount, setAmount] = useState('')
  const [maxUses, setMaxUses] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<TournamentCoupon | null>(null)

  const loadCoupons = useCallback(() => {
    tournamentsApi.listCoupons(tournament.id).then(setCoupons).catch(() => {})
  }, [tournament.id])

  useEffect(() => {
    api.get<{ slug: string | null }>('/settings/booking-slug')
      .then((r) => setSlug(r.data.slug))
      .catch(() => setSlug(null))
    loadCoupons()
  }, [loadCoupons])

  const link = slug ? `${window.location.origin}/torneio/${slug}/${tournament.id}` : null
  const fee = tournament.entryFee != null ? Number(tournament.entryFee) : 0

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Link copiado')
    } catch {
      toast.error('Não foi possível copiar — selecione o link e copie manualmente')
    }
  }

  async function addCoupon() {
    const value = parseMoney(amount)
    if (!code.trim()) { toast.error('Informe o código do cupom'); return }
    if (value === null || value <= 0) { toast.error('Informe o valor do desconto'); return }
    setSaving(true)
    try {
      const created = await tournamentsApi.createCoupon(tournament.id, {
        code: code.trim(),
        amount: value,
        maxUses: maxUses.trim() ? Number(maxUses) : null,
        expiresAt: expiresAt || null,
      })
      setCoupons((prev) => [created, ...prev])
      setCode(''); setAmount(''); setMaxUses(''); setExpiresAt('')
      setAdding(false)
      toast.success('Cupom criado')
    } catch (err) {
      const fe = getFieldErrors(err)
      toast.error((fe && Object.values(fe)[0]) ?? errMsg(err) ?? 'Erro ao criar cupom')
    } finally {
      setSaving(false)
    }
  }

  async function toggle(c: TournamentCoupon) {
    setBusyId(c.id)
    try {
      const updated = await tournamentsApi.setCouponActive(tournament.id, c.id, !c.active)
      setCoupons((prev) => prev.map((x) => (x.id === c.id ? updated : x)))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar cupom')
    } finally {
      setBusyId(null)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    setBusyId(deleting.id)
    try {
      await tournamentsApi.deleteCoupon(tournament.id, deleting.id)
      setCoupons((prev) => prev.filter((x) => x.id !== deleting.id))
      setDeleting(null)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir cupom')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
      {/* Link */}
      <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-primary-soft text-primary-soft-fg flex items-center justify-center"><Link2 size={16} /></span>
          <div>
            <p className="font-extrabold text-fg">Link de inscrição</p>
            <p className="text-xs text-fg-muted">
              {fee > 0 ? `Inscrição de ${formatCurrency(fee)}, paga na arena` : 'Inscrição gratuita'}
            </p>
          </div>
        </div>
        {slug === undefined ? (
          <p className="text-xs text-fg-muted">Carregando…</p>
        ) : link ? (
          <>
            <div className="flex gap-2">
              <input readOnly value={link} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono text-xs`} aria-label="Link de inscrição" />
              <Button size="sm" variant="secondary" onClick={copy} aria-label="Copiar link"><Copy size={14} /></Button>
              <a href={link} target="_blank" rel="noreferrer" aria-label="Abrir link"
                className="h-8 w-8 shrink-0 rounded-lg border border-border flex items-center justify-center text-fg-muted hover:bg-surface-hover">
                <ExternalLink size={14} />
              </a>
            </div>
            {tournament.status !== 'OPEN' && (
              <p className="flex items-start gap-1.5 text-xs text-tone-amber-fg">
                <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                O link só aceita inscrições com o torneio em "Inscrições abertas".
              </p>
            )}
          </>
        ) : (
          <p className="text-xs text-tone-amber-fg">
            A arena ainda não tem um endereço de link público. Defina em Agendamento online para gerar o link do torneio.
          </p>
        )}
      </div>

      {/* Cupons */}
      <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-primary-soft text-primary-soft-fg flex items-center justify-center"><Ticket size={16} /></span>
            <div>
              <p className="font-extrabold text-fg">Cupons de desconto</p>
              <p className="text-xs text-fg-muted">Desconto em R$, válido só no link deste torneio</p>
            </div>
          </div>
          {canEdit && !adding && (
            <Button size="sm" variant="secondary" onClick={() => setAdding(true)} disabled={fee <= 0}
              title={fee <= 0 ? 'Defina o valor da inscrição para usar cupons' : undefined}>
              <Plus size={14} /> Novo
            </Button>
          )}
        </div>

        {fee <= 0 && <p className="text-xs text-fg-muted">Defina o valor da inscrição no torneio para usar cupons.</p>}

        {adding && (
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border p-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-fg-muted">
              Código
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))} placeholder="AMIGO10" className={inputClass} maxLength={30} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-fg-muted">
              Desconto (R$)
              <MoneyInput bare optional value={amount} onValueChange={(v) => setAmount(v === null ? '' : v.toFixed(2).replace('.', ','))} placeholder="R$ 10,00" className={inputClass} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-fg-muted">
              Limite de usos (opcional)
              <input value={maxUses} onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ''))} placeholder="Ilimitado" inputMode="numeric" className={inputClass} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-fg-muted">
              Válido até (opcional)
              <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className={inputClass} />
            </label>
            <div className="col-span-2 flex justify-end gap-2 pt-1">
              <Button size="sm" variant="secondary" onClick={() => setAdding(false)} disabled={saving}>Cancelar</Button>
              <Button size="sm" onClick={addCoupon} loading={saving}>Criar cupom</Button>
            </div>
          </div>
        )}

        {coupons.length === 0 ? (
          !adding && fee > 0 && <p className="text-xs text-fg-muted">Nenhum cupom criado.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
            {coupons.map((c) => (
              <li key={c.id} className={`flex items-center gap-3 px-3 py-2 ${c.active ? '' : 'opacity-60'}`}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-fg font-mono">{c.code}</p>
                  <p className="text-[11px] text-fg-muted">
                    {formatCurrency(Number(c.amount))} de desconto
                    {' · '}{c.usedCount}{c.maxUses !== null ? `/${c.maxUses}` : ''} uso{c.usedCount === 1 ? '' : 's'}
                    {c.expiresAt ? ` · até ${formatDate(c.expiresAt)}` : ''}
                  </p>
                </div>
                {canEdit && (
                  <>
                    <button
                      type="button" role="switch" aria-checked={c.active} aria-label={c.active ? 'Desativar cupom' : 'Ativar cupom'}
                      disabled={busyId === c.id} onClick={() => toggle(c)}
                      className={`relative shrink-0 w-10 h-[22px] rounded-full transition-colors disabled:opacity-50 ${c.active ? 'bg-primary-500' : 'bg-border'}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 w-[18px] h-[18px] bg-surface rounded-full shadow transition-transform ${c.active ? 'translate-x-[18px]' : 'translate-x-0'}`} />
                    </button>
                    <button onClick={() => setDeleting(c)} aria-label={`Excluir cupom ${c.code}`}
                      className="p-1.5 text-fg-muted hover:text-tone-red-fg rounded-lg">
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={!!deleting && busyId === deleting.id}
        title="Excluir cupom"
        message={`Excluir o cupom ${deleting?.code ?? ''}? Inscrições que já usaram mantêm o desconto.`}
        confirmLabel="Excluir"
      />
    </div>
  )
}
