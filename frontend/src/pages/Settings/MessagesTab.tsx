import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Plus, Pencil, Trash2, Phone, MessageCircle, Clock, User, Store, AlertTriangle } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Spinner } from '../../components/ui/Spinner'
import {
  listWhatsAppMessages, createWhatsAppMessage, updateWhatsAppMessage, deleteWhatsAppMessage, saveOwnerNumber,
  type WhatsAppMessage, type WhatsAppMessageInput, type WhatsAppTriggerDef, type WhatsAppTrigger,
} from '../../api/whatsapp.api'
import { formatPhone } from '../../utils/format'
import { errMsg, getFieldErrors } from '../../utils/apiError'

// Configurações > Mensagens: mensagens automáticas de WhatsApp. Cada uma tem
// um gatilho (o que dispara o envio), para quem vai (cliente ou dono) e o
// texto com variáveis, trocadas pelos dados reais na hora do envio.

const inputClass =
  'w-full h-10 rounded-lg border border-border px-3 text-sm bg-surface text-fg outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30'

const UNITS = [
  { key: 'min', label: 'minutos', factor: 1 },
  { key: 'h', label: 'horas', factor: 60 },
  { key: 'd', label: 'dias', factor: 1440 },
] as const
type Unit = (typeof UNITS)[number]['key']

function splitOffset(minutes: number): { value: number; unit: Unit } {
  if (minutes % 1440 === 0) return { value: minutes / 1440, unit: 'd' }
  if (minutes % 60 === 0) return { value: minutes / 60, unit: 'h' }
  return { value: minutes, unit: 'min' }
}

function offsetLabel(minutes: number | null): string {
  const { value, unit } = splitOffset(minutes ?? 60)
  const names = { min: ['minuto', 'minutos'], h: ['hora', 'horas'], d: ['dia', 'dias'] }[unit]
  return `${value} ${value === 1 ? names[0] : names[1]} antes`
}

function render(template: string, def: WhatsAppTriggerDef | undefined): string {
  const samples = Object.fromEntries((def?.vars ?? []).map((v) => [v.key, v.sample]))
  return template.replace(/\{([a-z_]+)\}/g, (m, k: string) => (k in samples ? samples[k] : m))
}

// Negrito do WhatsApp (*texto*) na prévia.
function WhatsAppText({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*)/g)
  return (
    <>
      {parts.map((p, i) => (p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <strong key={i}>{p.slice(1, -1)}</strong> : <span key={i}>{p}</span>))}
    </>
  )
}

function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: () => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={onChange}
      className={`relative shrink-0 w-11 h-6 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-orange-500' : 'bg-border'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-surface rounded-full shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  )
}

export function MessagesTab() {
  const [loading, setLoading] = useState(true)
  const [messages, setMessages] = useState<WhatsAppMessage[]>([])
  const [triggers, setTriggers] = useState<WhatsAppTriggerDef[]>([])
  const [ownerNumber, setOwnerNumber] = useState('')
  const [savedOwner, setSavedOwner] = useState('')
  const [savingOwner, setSavingOwner] = useState(false)
  const [editing, setEditing] = useState<WhatsAppMessage | 'new' | null>(null)
  const [deleting, setDeleting] = useState<WhatsAppMessage | null>(null)
  const [deletingBusy, setDeletingBusy] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  useEffect(() => {
    listWhatsAppMessages()
      .then((d) => {
        setMessages(d.messages)
        setTriggers(d.triggers)
        setOwnerNumber(formatPhone(d.ownerNumber))
        setSavedOwner(formatPhone(d.ownerNumber))
      })
      .catch((err) => toast.error(errMsg(err) ?? 'Erro ao carregar mensagens'))
      .finally(() => setLoading(false))
  }, [])

  const triggerByKey = useMemo(() => new Map(triggers.map((t) => [t.key, t] as const)), [triggers])
  const ownerMissing = !savedOwner.trim() && messages.some((m) => m.active && m.recipient === 'OWNER')

  async function handleSaveOwner() {
    setSavingOwner(true)
    try {
      const saved = await saveOwnerNumber(ownerNumber)
      setOwnerNumber(formatPhone(saved.ownerNumber))
      setSavedOwner(formatPhone(saved.ownerNumber))
      toast.success('Número salvo')
    } catch (err) {
      const fe = getFieldErrors(err)
      toast.error((fe && Object.values(fe)[0]) ?? errMsg(err) ?? 'Erro ao salvar número')
    } finally {
      setSavingOwner(false)
    }
  }

  async function toggleActive(m: WhatsAppMessage) {
    setTogglingId(m.id)
    try {
      const updated = await updateWhatsAppMessage(m.id, {
        name: m.name, trigger: m.trigger, recipient: m.recipient, template: m.template,
        active: !m.active, offsetMinutes: m.offsetMinutes,
      })
      setMessages((prev) => prev.map((x) => (x.id === m.id ? updated : x)))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar mensagem')
    } finally {
      setTogglingId(null)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    setDeletingBusy(true)
    try {
      await deleteWhatsAppMessage(deleting.id)
      setMessages((prev) => prev.filter((x) => x.id !== deleting.id))
      setDeleting(null)
      toast.success('Mensagem excluída')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir mensagem')
    } finally {
      setDeletingBusy(false)
    }
  }

  function onSaved(saved: WhatsAppMessage) {
    setMessages((prev) => (prev.some((x) => x.id === saved.id) ? prev.map((x) => (x.id === saved.id ? saved : x)) : [...prev, saved]))
    setEditing(null)
  }

  if (loading) return <div className="flex justify-center py-12"><Spinner className="text-link" /></div>

  return (
    <div className="space-y-5">
      <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-border flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="text-sm font-semibold tracking-tight text-fg">Mensagens do WhatsApp</p>
            <p className="text-xs text-fg-muted mt-0.5">
              Mensagens enviadas automaticamente quando algo acontece na arena. Crie quantas quiser para cada gatilho.
            </p>
          </div>
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus size={15} /> Nova mensagem
          </Button>
        </div>

        <div className="px-5 sm:px-6 py-5 space-y-6">
          {triggers.map((t) => {
            const list = messages.filter((m) => m.trigger === t.key)
            return (
              <section key={t.key} className="space-y-2">
                <div>
                  <p className="text-sm font-semibold text-fg">{t.label}</p>
                  <p className="text-xs text-fg-muted">{t.description}</p>
                </div>
                {list.length === 0 ? (
                  <p className="text-xs text-fg-muted italic border border-dashed border-border rounded-lg px-3 py-2.5">
                    Nenhuma mensagem para este gatilho.
                  </p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                    {list.map((m) => (
                      <li key={m.id} className={`flex items-center gap-3 px-3 py-2.5 ${m.active ? '' : 'opacity-60'}`}>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-fg truncate">{m.name}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface-hover text-fg-muted">
                              {m.recipient === 'OWNER' ? <Store size={11} /> : <User size={11} />}
                              {m.recipient === 'OWNER' ? 'Dono da arena' : 'Cliente'}
                            </span>
                            {t.offset && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-tone-blue-bg text-tone-blue-fg">
                                <Clock size={11} /> {offsetLabel(m.offsetMinutes)}
                              </span>
                            )}
                            <span className="text-[11px] text-fg-muted truncate max-w-[260px]">{m.template.split('\n')[0]}</span>
                          </div>
                        </div>
                        <Switch
                          checked={m.active} label={m.active ? 'Desativar mensagem' : 'Ativar mensagem'}
                          disabled={togglingId === m.id} onChange={() => toggleActive(m)}
                        />
                        <button onClick={() => setEditing(m)} title="Editar" aria-label="Editar mensagem"
                          className="p-1.5 text-fg-muted hover:text-fg hover:bg-surface-hover rounded-lg">
                          <Pencil size={15} />
                        </button>
                        <button onClick={() => setDeleting(m)} title="Excluir" aria-label="Excluir mensagem"
                          className="p-1.5 text-fg-muted hover:text-tone-red-fg hover:bg-surface-hover rounded-lg">
                          <Trash2 size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      </div>

      {/* Número do dono */}
      <div className="bg-surface border border-border rounded-xl shadow-card px-5 sm:px-6 py-5 space-y-2">
        <p className="text-sm font-semibold tracking-tight text-fg">Número do dono</p>
        <p className="text-xs text-fg-muted">Recebe as mensagens com destinatário "Dono da arena".</p>
        {ownerMissing && (
          <p className="flex items-center gap-1.5 text-xs text-tone-amber-fg">
            <AlertTriangle size={13} /> Há mensagens para o dono ativas, mas nenhum número cadastrado.
          </p>
        )}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted" />
            <input
              type="text" inputMode="tel" placeholder="(11) 99999-9999" value={ownerNumber}
              onChange={(e) => setOwnerNumber(formatPhone(e.target.value))}
              className={`${inputClass} pl-9`}
            />
          </div>
          <Button size="md" variant="secondary" onClick={handleSaveOwner} loading={savingOwner} disabled={ownerNumber === savedOwner}>
            Salvar número
          </Button>
        </div>
      </div>

      {editing && (
        <MessageEditor
          message={editing === 'new' ? null : editing}
          triggers={triggers}
          triggerByKey={triggerByKey}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={deletingBusy}
        title="Excluir mensagem"
        message={`Excluir a mensagem "${deleting?.name ?? ''}"? Ela deixa de ser enviada.`}
        confirmLabel="Excluir"
      />
    </div>
  )
}

function MessageEditor({
  message, triggers, triggerByKey, onClose, onSaved,
}: {
  message: WhatsAppMessage | null
  triggers: WhatsAppTriggerDef[]
  triggerByKey: Map<WhatsAppTrigger, WhatsAppTriggerDef>
  onClose: () => void
  onSaved: (m: WhatsAppMessage) => void
}) {
  const initialOffset = splitOffset(message?.offsetMinutes ?? 60)
  const [name, setName] = useState(message?.name ?? '')
  const [trigger, setTrigger] = useState<WhatsAppTrigger>(message?.trigger ?? triggers[0]?.key ?? 'BOOKING_CREATED_PUBLIC')
  const [recipient, setRecipient] = useState(message?.recipient ?? 'CLIENT')
  const [template, setTemplate] = useState(message?.template ?? '')
  const [active, setActive] = useState(message?.active ?? true)
  const [offsetValue, setOffsetValue] = useState(String(initialOffset.value))
  const [offsetUnit, setOffsetUnit] = useState<Unit>(initialOffset.unit)
  const [saving, setSaving] = useState(false)
  const textRef = useRef<HTMLTextAreaElement>(null)

  const def = triggerByKey.get(trigger)

  function insertVar(key: string) {
    const tag = `{${key}}`
    const el = textRef.current
    if (!el) { setTemplate((t) => t + tag); return }
    const start = el.selectionStart ?? template.length
    const end = el.selectionEnd ?? template.length
    const next = template.slice(0, start) + tag + template.slice(end)
    setTemplate(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + tag.length, start + tag.length)
    })
  }

  async function save() {
    if (!name.trim()) { toast.error('Dê um nome à mensagem'); return }
    if (!template.trim()) { toast.error('Escreva o texto da mensagem'); return }
    let offsetMinutes: number | null = null
    if (def?.offset) {
      const factor = UNITS.find((u) => u.key === offsetUnit)?.factor ?? 1
      offsetMinutes = Math.round(Number(offsetValue.replace(',', '.')) * factor)
      if (!Number.isFinite(offsetMinutes) || offsetMinutes < 15) { toast.error('Antecedência mínima de 15 minutos'); return }
      if (offsetMinutes > 10080) { toast.error('Antecedência máxima de 7 dias'); return }
    }
    const input: WhatsAppMessageInput = { name: name.trim(), trigger, recipient, template, active, offsetMinutes }
    setSaving(true)
    try {
      const saved = message ? await updateWhatsAppMessage(message.id, input) : await createWhatsAppMessage(input)
      toast.success(message ? 'Mensagem atualizada' : 'Mensagem criada')
      onSaved(saved)
    } catch (err) {
      const fe = getFieldErrors(err)
      toast.error((fe && Object.values(fe)[0]) ?? errMsg(err) ?? 'Erro ao salvar mensagem')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={message ? 'Editar mensagem' : 'Nova mensagem'}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={save} loading={saving}>Salvar</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5">
        <div className="flex flex-col gap-4 min-w-0">
          <label className="flex flex-col gap-1 text-sm font-medium text-fg-muted">
            Nome da mensagem
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Confirmação para o cliente" className={inputClass} maxLength={80} />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium text-fg-muted">
            Gatilho (quando enviar)
            <select value={trigger} onChange={(e) => setTrigger(e.target.value as WhatsAppTrigger)} className={inputClass}>
              {triggers.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
            {def && <span className="text-xs font-normal text-fg-muted">{def.description}</span>}
          </label>

          {def?.offset && (
            <div className="flex flex-col gap-1 text-sm font-medium text-fg-muted">
              Antecedência
              <div className="flex gap-2">
                <input
                  value={offsetValue} inputMode="numeric" aria-label="Antecedência"
                  onChange={(e) => setOffsetValue(e.target.value.replace(/[^\d,]/g, ''))}
                  className={`${inputClass} w-24`}
                />
                <select value={offsetUnit} onChange={(e) => setOffsetUnit(e.target.value as Unit)} className={`${inputClass} w-32`} aria-label="Unidade">
                  {UNITS.map((u) => <option key={u.key} value={u.key}>{u.label}</option>)}
                </select>
                <span className="self-center text-xs font-normal">antes do horário</span>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1 text-sm font-medium text-fg-muted">
            Enviar para
            <div className="grid grid-cols-2 gap-2">
              {([['CLIENT', 'Cliente', User], ['OWNER', 'Dono da arena', Store]] as const).map(([key, label, Icon]) => (
                <button
                  key={key} type="button" onClick={() => setRecipient(key)}
                  className={`h-10 rounded-lg border text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    recipient === key ? 'border-primary-500 bg-primary-500/10 text-fg' : 'border-border text-fg-muted hover:bg-surface-hover'
                  }`}
                >
                  <Icon size={15} /> {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-fg-muted">Texto</span>
            <div className="flex flex-wrap gap-1.5">
              {(def?.vars ?? []).map((v) => (
                <button key={v.key} type="button" onClick={() => insertVar(v.key)} title={v.desc}
                  className="px-2 py-0.5 bg-tone-blue-bg text-tone-blue-fg text-xs rounded-md font-mono hover:brightness-95">
                  {`{${v.key}}`}
                </button>
              ))}
            </div>
            <textarea
              ref={textRef} value={template} onChange={(e) => setTemplate(e.target.value)} rows={11} maxLength={4000}
              placeholder="Olá, *{nome}*! ..."
              className="w-full px-3 py-2.5 text-sm font-mono border border-border rounded-lg bg-surface-hover text-fg outline-none focus:border-primary-500 resize-y leading-relaxed"
            />
            <p className="text-[11px] text-fg-muted">Clique numa variável para inserir onde está o cursor. Use *texto* para negrito.</p>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
            <div>
              <p className="text-sm font-medium text-fg">Mensagem ativa</p>
              <p className="text-xs text-fg-muted">Desativada, ela fica salva mas não é enviada.</p>
            </div>
            <Switch checked={active} onChange={() => setActive((a) => !a)} label="Mensagem ativa" />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-fg-muted flex items-center gap-1.5"><MessageCircle size={14} /> Prévia</span>
          <div className="rounded-xl p-3 bg-tone-green-bg border border-border min-h-[200px]">
            {template.trim() ? (
              <div className="ml-auto max-w-full rounded-lg rounded-tr-none bg-surface px-3 py-2 shadow-sm text-[13px] text-fg whitespace-pre-wrap break-words leading-relaxed">
                <WhatsAppText text={render(template, def)} />
              </div>
            ) : (
              <p className="text-xs text-fg-muted italic">A prévia aparece aqui, com dados de exemplo.</p>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}
