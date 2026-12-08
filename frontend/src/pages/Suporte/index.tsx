import { useEffect, useState } from 'react'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { LifeBuoy, Plus, Download, Paperclip, X, MessageSquare, Clock, CheckCircle2, XCircle, AlertCircle, Loader2, Send } from 'lucide-react'
import { listMyTickets, createSupportTicket, listTicketMessages, sendTicketMessage, getMyTicket } from '../../api/support.api'
import type { SupportTicket, TicketMessage } from '../../api/support.api'
import { useAttachmentPicker } from '../../hooks/useAttachmentPicker'
import { downloadAttachment, isImageAttachment, attachmentDataUrl } from '../../utils/attachment'
import { errMsg, getFieldErrors } from '../../utils/apiError'
import toast from 'react-hot-toast'

const ATTACHMENT_ACCEPT = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip'

function MessageAttachment({ base64, name }: { base64: string; name: string }) {
  if (isImageAttachment(name)) {
    return (
      <a href={attachmentDataUrl(base64, name)} target="_blank" rel="noreferrer" className="block mt-1.5">
        <img src={attachmentDataUrl(base64, name)} alt={name} className="max-h-40 rounded-lg border border-black/10" />
      </a>
    )
  }
  return (
    <button
      type="button"
      onClick={() => downloadAttachment(base64, name)}
      className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-1 text-xs rounded-lg bg-black/10 hover:bg-black/20 transition-colors truncate max-w-full"
    >
      <Download size={11} className="shrink-0" />
      <span className="truncate">{name}</span>
    </button>
  )
}

const STATUS_STYLES: Record<string, { bg: string; text: string; icon: typeof Clock; label: string }> = {
  OPEN:        { bg: 'bg-tone-blue-bg',   text: 'text-tone-blue-fg',   icon: Clock,         label: 'Aberto' },
  IN_PROGRESS: { bg: 'bg-primary-soft', text: 'text-link', icon: AlertCircle,   label: 'Em Andamento' },
  RESOLVED:    { bg: 'bg-tone-green-bg', text: 'text-tone-green-fg', icon: CheckCircle2, label: 'Resolvido' },
  CLOSED:      { bg: 'bg-surface-hover',      text: 'text-fg-muted',   icon: XCircle,       label: 'Fechado' },
}

function formatDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function TicketThread({ ticket, onChanged }: { ticket: SupportTicket; onChanged: () => void }) {
  const expanded = true
  const [messages, setMessages] = useState<TicketMessage[] | null>(null)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [attachmentBase64, setAttachmentBase64] = useState<string | null>(ticket.attachmentBase64 ?? null)
  const [newMessage, setNewMessage] = useState('')
  const [sending, setSending] = useState(false)
  const { attachment, handleFileChange, clear: clearAttachment } = useAttachmentPicker()
  const s = STATUS_STYLES[ticket.status] ?? STATUS_STYLES.OPEN
  const StatusIcon = s.icon
  const hasReply = (ticket._count?.messages ?? 0) > 0 || !!ticket.replyText

  useEffect(() => {
    if (!expanded || messages !== null) return
    setLoadingMessages(true)
    listTicketMessages(ticket.id)
      .then(setMessages)
      .catch(() => toast.error('Erro ao carregar conversa'))
      .finally(() => setLoadingMessages(false))
  }, [expanded, messages, ticket.id])

  useEffect(() => {
    if (!expanded || !ticket.attachmentName || attachmentBase64) return
    getMyTicket(ticket.id)
      .then((t) => setAttachmentBase64(t.attachmentBase64))
      .catch(() => toast.error('Erro ao carregar anexo'))
  }, [expanded, attachmentBase64, ticket.id, ticket.attachmentName])

  async function handleSend() {
    if (!newMessage.trim() && !attachment) return
    setSending(true)
    try {
      const message = await sendTicketMessage(ticket.id, {
        body: newMessage.trim() || attachment!.name,
        attachmentBase64: attachment?.base64,
        attachmentName: attachment?.name,
      })
      setMessages((prev) => [...(prev ?? []), message])
      setNewMessage('')
      clearAttachment()
      onChanged()
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      toast.error((fieldErrors && Object.values(fieldErrors)[0]) ?? errMsg(err) ?? 'Erro ao enviar mensagem')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden flex flex-col">
      <div className="flex items-start gap-3 p-4 border-b border-border">
        <div className={`mt-0.5 p-1.5 rounded-lg shrink-0 ${s.bg}`}>
          <StatusIcon size={14} className={s.text} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold tracking-tight text-fg">{ticket.title}</p>
          <div className="flex items-center gap-2 flex-wrap mt-1">
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${s.bg} ${s.text}`}>
              {s.label}
            </span>
            {hasReply && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-tone-green-bg text-tone-green-fg">
                <MessageSquare size={10} /> Respondido
              </span>
            )}
            <span className="text-xs text-fg-muted">Aberto em {formatDate(ticket.createdAt)}</span>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="p-4 space-y-4">
          {/* Minha descrição */}
          <div>
            <p className="text-xs font-semibold text-fg-muted uppercase tracking-wider italic mb-2">Sua mensagem</p>
            <p className="text-sm text-fg whitespace-pre-wrap bg-surface-hover rounded-lg p-3 leading-relaxed">
              {ticket.description}
            </p>
          </div>

          {ticket.attachmentName && (
            <div>
              <p className="text-xs font-semibold text-fg-muted uppercase tracking-wider italic mb-2">Anexo</p>
              <button
                onClick={() => attachmentBase64 && downloadAttachment(attachmentBase64, ticket.attachmentName!)}
                disabled={!attachmentBase64}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-sm text-link bg-primary-soft border border-primary-500/30 rounded-lg hover:bg-primary-soft transition-colors disabled:opacity-50"
              >
                {attachmentBase64 ? <Download size={14} /> : <Loader2 size={14} className="animate-spin" />}
                {ticket.attachmentName}
              </button>
            </div>
          )}

          {/* Conversa */}
          <div>
            <p className="text-xs font-semibold text-fg-muted uppercase tracking-wider italic mb-2">Conversa</p>
            {loadingMessages ? (
              <div className="flex justify-center py-4">
                <Loader2 size={18} className="animate-spin text-fg-muted" />
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {messages && messages.length > 0 ? (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                        m.authorType === 'TENANT'
                          ? 'self-end bg-primary-500 text-on-brand'
                          : 'self-start bg-surface-hover text-fg'
                      }`}
                    >
                      {m.authorType === 'SUPPORT' && (
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-fg-muted mb-0.5">
                          {m.authorName ?? 'Equipe ArenaHub'}
                        </p>
                      )}
                      <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.body}</p>
                      {m.attachmentBase64 && m.attachmentName && (
                        <MessageAttachment base64={m.attachmentBase64} name={m.attachmentName} />
                      )}
                      <p className={`text-[10px] mt-1 ${m.authorType === 'TENANT' ? 'opacity-70' : 'text-fg-muted'}`}>
                        {formatDate(m.createdAt)}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="flex items-center gap-2 text-xs text-fg-muted bg-surface-hover rounded-lg px-3 py-2.5">
                    <Clock size={13} />
                    Aguardando resposta da equipe de suporte…
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="flex flex-col gap-2">
            {attachment && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-primary-soft border border-primary-500/30 rounded-lg self-start max-w-full">
                <Paperclip size={13} className="text-link shrink-0" />
                <span className="text-xs text-link truncate">{attachment.name}</span>
                <button type="button" onClick={clearAttachment} className="text-link hover:text-link shrink-0">
                  <X size={13} />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <label className="shrink-0 p-2.5 text-fg-muted hover:text-link border border-border rounded-lg cursor-pointer transition-colors">
                <Paperclip size={16} />
                <input type="file" accept={ATTACHMENT_ACCEPT} onChange={handleFileChange} className="hidden" />
              </label>
              <textarea
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() } }}
                rows={2}
                maxLength={5000}
                placeholder="Escreva uma mensagem…"
                className="flex-1 px-3 py-2 text-sm border border-border rounded-lg bg-surface text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
              />
              <button
                onClick={handleSend}
                disabled={sending || (!newMessage.trim() && !attachment)}
                className="shrink-0 p-2.5 bg-primary-500 hover:bg-primary-600 disabled:opacity-50 text-white rounded-lg transition-colors"
              >
                {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function NewTicketModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const { attachment, handleFileChange, clear: clearAttachment } = useAttachmentPicker()
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || !description.trim()) return
    setLoading(true)
    try {
      await createSupportTicket({ title: title.trim(), description: description.trim(), attachmentBase64: attachment?.base64, attachmentName: attachment?.name })
      toast.success('Ticket enviado!')
      onSuccess()
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      toast.error((fieldErrors && Object.values(fieldErrors)[0]) ?? errMsg(err) ?? 'Erro ao enviar ticket.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-overlay/50" onClick={onClose} />
      <div className="relative bg-surface rounded-2xl shadow-card w-full max-w-lg max-h-[90vh] max-h-[90dvh] flex flex-col border border-border">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <LifeBuoy size={18} className="text-link" />
            <h3 className="text-sm font-semibold tracking-tight text-fg">Novo Ticket</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-fg-muted hover:bg-surface-hover transition-colors text-lg leading-none">×</button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto min-h-0">
          <div>
            <label className="block text-sm font-medium text-fg-muted mb-1.5">Título <span className="text-tone-red-fg">*</span></label>
            <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Descreva o problema brevemente" maxLength={200} required
              className="w-full px-3 py-2.5 text-sm border border-border rounded-lg bg-surface text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-primary-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-fg-muted mb-1.5">Descrição <span className="text-tone-red-fg">*</span></label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Detalhe o que aconteceu, passos para reproduzir, etc." rows={5} maxLength={5000} required
              className="w-full px-3 py-2.5 text-sm border border-border rounded-lg bg-surface text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none" />
            <p className="text-xs text-right text-fg-muted mt-1">{description.length}/5000</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-fg-muted mb-1.5">Anexo <span className="text-fg-muted font-normal">(opcional, máx. 2 MB)</span></label>
            {attachment ? (
              <div className="flex items-center gap-2 px-3 py-2.5 bg-primary-soft border border-primary-500/30 rounded-lg">
                <Paperclip size={14} className="text-link shrink-0" />
                <span className="text-sm text-link truncate flex-1">{attachment.name}</span>
                <button type="button" onClick={clearAttachment} className="text-link hover:text-link text-xs">×</button>
              </div>
            ) : (
              <label className="flex items-center gap-2 w-full px-3 py-2.5 border border-dashed border-border rounded-lg text-sm text-fg-muted hover:border-primary-500 hover:text-link transition-colors cursor-pointer">
                <Paperclip size={15} /> Clique para anexar
                <input type="file" accept={ATTACHMENT_ACCEPT} onChange={handleFileChange} className="hidden" />
              </label>
            )}
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-border text-sm font-semibold text-fg-muted rounded-lg hover:bg-surface-hover transition-colors">Cancelar</button>
            <button type="submit" disabled={loading || !title.trim() || !description.trim()}
              className="flex-1 py-2.5 bg-primary-500 hover:bg-primary-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2">
              {loading ? <><Loader2 size={15} className="animate-spin" /> Enviando…</> : 'Enviar Ticket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function SuportePage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)

  async function load(opts?: { silent?: boolean }) {
    if (!opts?.silent) setLoading(true)
    try {
      const data = await listMyTickets()
      setTickets(data)
    } catch {
      toast.error('Erro ao carregar tickets')
    } finally {
      if (!opts?.silent) setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const openCount = tickets.filter(t => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length
  const resolvedCount = tickets.filter(t => t.status === 'RESOLVED' || t.status === 'CLOSED').length

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = tickets.find((t) => t.id === selectedId) ?? null

  return (
    <Layout title="Suporte" subtitle="Fale com o time do Grupo MK" breadcrumb="Ajuda">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-sm text-fg-muted">
            <span><strong className="text-fg italic text-lg tracking-tight">{tickets.length}</strong> total</span>
            <span><strong className="text-link italic text-lg tracking-tight">{openCount}</strong> em aberto</span>
            <span><strong className="text-tone-green-fg italic text-lg tracking-tight">{resolvedCount}</strong> resolvidos</span>
          </div>
          <Button onClick={() => setShowNew(true)}>
            <Plus size={16} />
            Novo Ticket
          </Button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-20 rounded-xl bg-surface-hover animate-pulse" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="py-20 text-center bg-surface border border-border rounded-xl shadow-card">
            <LifeBuoy size={44} className="mx-auto text-fg-muted mb-4" />
            <p className="text-fg font-semibold">Nenhum ticket aberto ainda</p>
            <p className="text-sm text-fg-muted mt-1 mb-5">Encontrou algum problema? Abra um chamado.</p>
            <Button onClick={() => setShowNew(true)}>
              <Plus size={15} /> Abrir Ticket
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-5 items-start">
            <div className={`${selected ? 'hidden lg:flex' : 'flex'} flex-col gap-2`}>
              {tickets.map((t) => {
                const st = STATUS_STYLES[t.status] ?? STATUS_STYLES.OPEN
                const active = t.id === selectedId
                return (
                  <button
                    key={t.id}
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                      active ? 'bg-surface border-primary-500 shadow-card' : 'bg-surface border-border hover:bg-surface-hover'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${st.bg} ${st.text}`}>{st.label}</span>
                      {((t._count?.messages ?? 0) > 0 || !!t.replyText) && <MessageSquare size={12} className="text-tone-green-fg" />}
                      {t.attachmentName && <Paperclip size={12} className="text-fg-muted" />}
                    </div>
                    <p className="text-sm font-semibold text-fg truncate">{t.title}</p>
                    <p className="text-xs text-fg-muted mt-0.5">{formatDate(t.createdAt)}</p>
                  </button>
                )
              })}
            </div>

            <div className={`${selected ? 'block' : 'hidden lg:block'} min-w-0`}>
              {selected ? (
                <>
                  <button onClick={() => setSelectedId(null)} className="lg:hidden mb-3 text-sm font-semibold text-link">← Voltar aos chamados</button>
                  <TicketThread key={selected.id} ticket={selected} onChanged={() => load({ silent: true })} />
                </>
              ) : (
                <div className="py-20 text-center bg-surface border border-border rounded-xl shadow-card text-sm text-fg-muted">
                  Selecione um chamado para ver a conversa.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showNew && (
        <NewTicketModal
          onClose={() => setShowNew(false)}
          onSuccess={() => { setShowNew(false); load() }}
        />
      )}
    </Layout>
  )
}
