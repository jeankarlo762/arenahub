import { useEffect, useState } from 'react'
import { Layout } from '../../components/layout/Layout'
import { LifeBuoy, ChevronDown, Plus, Download, Paperclip, X, MessageSquare, Clock, CheckCircle2, XCircle, AlertCircle, Loader2, Send } from 'lucide-react'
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
  OPEN:        { bg: 'bg-blue-100 dark:bg-blue-900/30',   text: 'text-blue-700 dark:text-blue-400',   icon: Clock,         label: 'Aberto' },
  IN_PROGRESS: { bg: 'bg-orange-100 dark:bg-orange-900/30', text: 'text-orange-700 dark:text-orange-400', icon: AlertCircle,   label: 'Em Andamento' },
  RESOLVED:    { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-700 dark:text-green-400', icon: CheckCircle2, label: 'Resolvido' },
  CLOSED:      { bg: 'bg-gray-100 dark:bg-gray-700',      text: 'text-gray-600 dark:text-gray-400',   icon: XCircle,       label: 'Fechado' },
}

function formatDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function TicketCard({ ticket, onChanged }: { ticket: SupportTicket; onChanged: () => void }) {
  const [expanded, setExpanded] = useState(false)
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
    <div className={`bg-white dark:bg-gray-900 border rounded-xl overflow-hidden transition-all ${
      hasReply ? 'border-green-200 dark:border-green-800' : 'border-gray-200 dark:border-gray-700'
    }`}>
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-start gap-3 p-4 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left"
      >
        <div className={`mt-0.5 p-1.5 rounded-lg shrink-0 ${s.bg}`}>
          <StatusIcon size={14} className={s.text} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${s.bg} ${s.text}`}>
              {s.label}
            </span>
            {hasReply && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">
                <MessageSquare size={10} /> Respondido
              </span>
            )}
            {ticket.attachmentName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
                <Download size={10} /> anexo
              </span>
            )}
          </div>
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 mt-1 truncate">{ticket.title}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Aberto em {formatDate(ticket.createdAt)}</p>
        </div>
        <ChevronDown size={16} className={`text-gray-400 dark:text-gray-500 shrink-0 mt-1 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>

      {expanded && (
        <div className="border-t border-gray-100 dark:border-gray-800 p-4 space-y-4">
          {/* Minha descrição */}
          <div>
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">Sua mensagem</p>
            <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap bg-gray-50 dark:bg-gray-800 rounded-lg p-3 leading-relaxed">
              {ticket.description}
            </p>
          </div>

          {ticket.attachmentName && (
            <div>
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">Anexo</p>
              <button
                onClick={() => attachmentBase64 && downloadAttachment(attachmentBase64, ticket.attachmentName!)}
                disabled={!attachmentBase64}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-sm text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-700 rounded-lg hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-colors disabled:opacity-50"
              >
                {attachmentBase64 ? <Download size={14} /> : <Loader2 size={14} className="animate-spin" />}
                {ticket.attachmentName}
              </button>
            </div>
          )}

          {/* Conversa */}
          <div>
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">Conversa</p>
            {loadingMessages ? (
              <div className="flex justify-center py-4">
                <Loader2 size={18} className="animate-spin text-gray-300 dark:text-gray-600" />
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {messages && messages.length > 0 ? (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[85%] rounded-xl px-3 py-2 ${
                        m.authorType === 'TENANT'
                          ? 'self-end bg-orange-500 text-white'
                          : 'self-start bg-green-50 dark:bg-green-900/10 border border-green-200 dark:border-green-800 text-green-900 dark:text-green-200'
                      }`}
                    >
                      {m.authorType === 'SUPPORT' && (
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-green-700 dark:text-green-400 mb-0.5">
                          {m.authorName ?? 'Equipe ArenaHub'}
                        </p>
                      )}
                      <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.body}</p>
                      {m.attachmentBase64 && m.attachmentName && (
                        <MessageAttachment base64={m.attachmentBase64} name={m.attachmentName} />
                      )}
                      <p className={`text-[10px] mt-1 ${m.authorType === 'TENANT' ? 'text-orange-100' : 'text-green-600/70 dark:text-green-500/70'}`}>
                        {formatDate(m.createdAt)}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="flex items-center gap-2 text-xs text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2.5">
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
              <div className="flex items-center gap-2 px-3 py-1.5 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-700 rounded-lg self-start max-w-full">
                <Paperclip size={13} className="text-orange-500 shrink-0" />
                <span className="text-xs text-orange-700 dark:text-orange-300 truncate">{attachment.name}</span>
                <button type="button" onClick={clearAttachment} className="text-orange-400 hover:text-orange-600 shrink-0">
                  <X size={13} />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <label className="shrink-0 p-2.5 text-gray-400 dark:text-gray-500 hover:text-orange-500 border border-gray-300 dark:border-gray-600 rounded-lg cursor-pointer transition-colors">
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
                className="flex-1 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-400 dark:focus:ring-orange-600 resize-none"
              />
              <button
                onClick={handleSend}
                disabled={sending || (!newMessage.trim() && !attachment)}
                className="shrink-0 p-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-lg transition-colors"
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
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-lg border border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <LifeBuoy size={18} className="text-orange-500" />
            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">Novo Ticket</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-lg leading-none">×</button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Título <span className="text-red-500">*</span></label>
            <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Descreva o problema brevemente" maxLength={200} required
              className="w-full px-3 py-2.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-400 dark:focus:ring-orange-600" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Descrição <span className="text-red-500">*</span></label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Detalhe o que aconteceu, passos para reproduzir, etc." rows={5} maxLength={5000} required
              className="w-full px-3 py-2.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-400 dark:focus:ring-orange-600 resize-none" />
            <p className="text-xs text-right text-gray-400 dark:text-gray-500 mt-1">{description.length}/5000</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Anexo <span className="text-gray-400 dark:text-gray-500 font-normal">(opcional, máx. 2 MB)</span></label>
            {attachment ? (
              <div className="flex items-center gap-2 px-3 py-2.5 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-700 rounded-lg">
                <Paperclip size={14} className="text-orange-500 shrink-0" />
                <span className="text-sm text-orange-700 dark:text-orange-300 truncate flex-1">{attachment.name}</span>
                <button type="button" onClick={clearAttachment} className="text-orange-400 hover:text-orange-600 text-xs">×</button>
              </div>
            ) : (
              <label className="flex items-center gap-2 w-full px-3 py-2.5 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg text-sm text-gray-500 dark:text-gray-400 hover:border-orange-400 hover:text-orange-500 transition-colors cursor-pointer">
                <Paperclip size={15} /> Clique para anexar
                <input type="file" accept={ATTACHMENT_ACCEPT} onChange={handleFileChange} className="hidden" />
              </label>
            )}
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-gray-300 dark:border-gray-600 text-sm font-medium text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">Cancelar</button>
            <button type="submit" disabled={loading || !title.trim() || !description.trim()}
              className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2">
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

  return (
    <Layout title="Suporte" breadcrumb="Ajuda">
      <div className="p-6 max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-orange-100 dark:bg-orange-900/30 rounded-xl">
              <LifeBuoy size={22} className="text-orange-600 dark:text-orange-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Suporte</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">Seus chamados com a equipe ArenaHub</p>
            </div>
          </div>
          <button
            onClick={() => setShowNew(true)}
            className="flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium rounded-xl transition-colors"
          >
            <Plus size={16} />
            Novo Ticket
          </button>
        </div>

        {/* Stats */}
        {tickets.length > 0 && (
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl p-3 text-center">
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{tickets.length}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Total</p>
            </div>
            <div className="bg-white dark:bg-gray-900 border border-orange-200 dark:border-orange-800 rounded-xl p-3 text-center">
              <p className="text-2xl font-bold text-orange-600 dark:text-orange-400">{openCount}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Em aberto</p>
            </div>
            <div className="bg-white dark:bg-gray-900 border border-green-200 dark:border-green-800 rounded-xl p-3 text-center">
              <p className="text-2xl font-bold text-green-600 dark:text-green-400">{resolvedCount}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Resolvidos</p>
            </div>
          </div>
        )}

        {/* Tickets list */}
        <div className="space-y-3">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-20 rounded-xl bg-gray-100 dark:bg-gray-800 animate-pulse" />
            ))
          ) : tickets.length === 0 ? (
            <div className="py-20 text-center bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl">
              <LifeBuoy size={44} className="mx-auto text-gray-200 dark:text-gray-700 mb-4" />
              <p className="text-gray-600 dark:text-gray-300 font-medium">Nenhum ticket aberto ainda</p>
              <p className="text-sm text-gray-400 dark:text-gray-500 mt-1 mb-5">Encontrou algum problema? Abra um chamado.</p>
              <button
                onClick={() => setShowNew(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium rounded-xl transition-colors"
              >
                <Plus size={15} /> Abrir Ticket
              </button>
            </div>
          ) : (
            tickets.map(t => <TicketCard key={t.id} ticket={t} onChanged={() => load({ silent: true })} />)
          )}
        </div>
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
