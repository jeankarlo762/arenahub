import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import {
  X, Mail, Phone, MapPin, Copy, ExternalLink, FileText, Send, Download,
  CheckCircle2, LayoutGrid, CalendarDays, Beer, LifeBuoy, KeyRound, Eye, EyeOff,
  ChevronDown, ChevronUp, Trash2,
} from 'lucide-react'
import { cn } from '../../utils/cn'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { PipelineLead } from '../../types/pipeline'
import { TenantUser } from '../../types/tenant'
import { formatCurrency } from '../../utils/format'
import { errMsg } from '../../utils/apiError'
import * as pipelineApi from '../../api/pipeline.api'
import * as contractsApi from '../../api/contracts.api'
import * as briefingApi from '../../api/briefing.api'
import * as superAdminApi from '../../api/superadmin.api'
import * as supportApi from '../../api/support.api'

type Tab = 'overview' | 'dashboard' | 'contract' | 'briefing' | 'users' | 'support'

const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Visão geral' },
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'contract', label: 'Contrato' },
  { key: 'briefing', label: "Briefing's" },
  { key: 'users', label: 'Usuários' },
  { key: 'support', label: 'Suporte' },
]

const CONTRACT_STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Rascunho — ainda não enviado',
  SENT: 'Enviado — aguardando assinatura do cliente',
  SIGNED: 'Assinado',
  CANCELLED: 'Inativo',
}

const TICKET_STATUS_LABEL: Record<string, string> = {
  OPEN: 'Aberto', IN_PROGRESS: 'Em andamento', RESOLVED: 'Resolvido', CLOSED: 'Fechado',
}
const TICKET_STATUS_COLOR: Record<string, string> = {
  OPEN: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  IN_PROGRESS: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  RESOLVED: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  CLOSED: 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
}

function copyText(text: string, label: string) {
  navigator.clipboard.writeText(text)
    .then(() => toast.success(`${label} copiado`))
    .catch(() => toast.error('Não foi possível copiar'))
}

function formatBriefingAnswer(field: briefingApi.BriefingField, value: unknown): string {
  switch (field.fieldType) {
    case 'BOOLEAN':
      return value ? 'Sim' : 'Não'
    case 'MULTISELECT':
      return Array.isArray(value) && value.length ? value.join(', ') : '—'
    case 'COURTS_LIST':
      return Array.isArray(value) ? `${value.length} quadra(s) cadastrada(s)` : '—'
    case 'BUSINESS_HOURS':
      return Array.isArray(value) ? `${value.length} dia(s) configurado(s)` : '—'
    case 'PAYMENT_FEES':
      return Array.isArray(value) ? `${value.length} forma(s) de pagamento configurada(s)` : '—'
    case 'BAR_PRODUCTS':
      return Array.isArray(value) ? `${value.length} produto(s) de bar` : '—'
    default:
      return value === null || value === undefined || value === '' ? '—' : String(value)
  }
}

interface BriefingSection {
  responseId: string
  type: briefingApi.BriefingTemplateType
  templateName: string
  submittedAt: string
  items: { fieldId: string; label: string; display: string }[]
}

function buildBriefingSections(
  responses: briefingApi.BriefingResponse[],
  templates: Record<string, briefingApi.BriefingTemplate>,
): BriefingSection[] {
  return responses
    .map((r) => {
      const template = templates[r.templateId]
      const items = template
        ? template.fields
          .filter((f) => r.answers[f.id] !== undefined)
          .map((f) => ({ fieldId: f.id, label: f.label, display: formatBriefingAnswer(f, r.answers[f.id]) }))
        : Object.entries(r.answers).map(([fieldId, value]) => ({ fieldId, label: fieldId, display: String(value) }))
      return {
        responseId: r.id,
        type: r.type,
        templateName: template?.name ?? '(formulário removido)',
        submittedAt: r.submittedAt,
        items,
      }
    })
    .sort((a, b) => (a.type === b.type ? 0 : a.type === 'CADASTRO' ? -1 : 1))
}

function InfoRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">{icon}{children}</div>
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">{label}</p>
      <p className="text-sm text-gray-800 dark:text-gray-200 mt-0.5">{value || '—'}</p>
    </div>
  )
}

function StatCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex flex-col gap-1">
      <div className="flex items-center gap-2 text-gray-400">{icon}<span className="text-xs font-medium uppercase tracking-wide">{label}</span></div>
      <p className="text-xl font-bold text-gray-900 dark:text-gray-100">{value}</p>
      {sub && <p className="text-xs text-gray-400">{sub}</p>}
    </div>
  )
}

export function ClienteDetailDrawer({ lead, open, onClose, onUpdated }: {
  lead: PipelineLead | null
  open: boolean
  onClose: () => void
  onUpdated: (lead: PipelineLead) => void
}) {
  const [tab, setTab] = useState<Tab>('overview')
  const [busy, setBusy] = useState(false)

  const [briefingResponses, setBriefingResponses] = useState<briefingApi.BriefingResponse[]>([])
  const [briefingTemplates, setBriefingTemplates] = useState<Record<string, briefingApi.BriefingTemplate>>({})
  const [briefingLoading, setBriefingLoading] = useState(false)

  const [dashboard, setDashboard] = useState<superAdminApi.TenantDashboardSummary | null>(null)
  const [dashboardLoading, setDashboardLoading] = useState(false)
  const [courts, setCourts] = useState<superAdminApi.TenantCourt[] | null>(null)
  const [deletingCourtId, setDeletingCourtId] = useState<string | null>(null)

  const [tenantUsers, setTenantUsers] = useState<TenantUser[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [resetDrafts, setResetDrafts] = useState<Record<string, string>>({})
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({})
  const [resettingId, setResettingId] = useState<string | null>(null)

  const [tickets, setTickets] = useState<supportApi.SupportTicket[]>([])
  const [ticketsLoading, setTicketsLoading] = useState(false)
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null)
  const [ticketMessages, setTicketMessages] = useState<Record<string, supportApi.TicketMessage[]>>({})

  const tenantId = lead?.tenantId ?? null

  useEffect(() => { setTab('overview') }, [lead?.id])

  // Briefing — carrega assim que o lead abre (independe de aba, é rápido).
  useEffect(() => {
    if (!lead?.id) { setBriefingResponses([]); setBriefingTemplates({}); return }
    setBriefingLoading(true)
    briefingApi.getLeadResponses(lead.id)
      .then(async (responses) => {
        setBriefingResponses(responses)
        const templateIds = [...new Set(responses.map((r) => r.templateId))]
        const templates = await Promise.all(templateIds.map((id) => briefingApi.getTemplate(id).catch(() => null)))
        const map: Record<string, briefingApi.BriefingTemplate> = {}
        templates.forEach((t) => { if (t) map[t.id] = t })
        setBriefingTemplates(map)
      })
      .catch(() => {})
      .finally(() => setBriefingLoading(false))
  }, [lead?.id])

  // Dashboard/Usuários/Suporte — só carregam quando a aba é aberta pela
  // primeira vez (evita 3 requisições extras pra quem só olha a Visão geral).
  useEffect(() => {
    if (tab === 'dashboard' && tenantId && !dashboard && !dashboardLoading) {
      setDashboardLoading(true)
      superAdminApi.getTenantDashboardSummary(tenantId)
        .then(setDashboard)
        .catch(() => toast.error('Erro ao carregar o dashboard do cliente'))
        .finally(() => setDashboardLoading(false))
    }
    if (tab === 'dashboard' && tenantId && !courts) {
      superAdminApi.listTenantCourts(tenantId)
        .then(setCourts)
        .catch(() => toast.error('Erro ao carregar as quadras'))
    }
    if (tab === 'users' && tenantId && tenantUsers.length === 0 && !usersLoading) {
      setUsersLoading(true)
      superAdminApi.listTenantUsers(tenantId)
        .then(setTenantUsers)
        .catch(() => toast.error('Erro ao carregar usuários'))
        .finally(() => setUsersLoading(false))
    }
    if (tab === 'support' && tenantId && tickets.length === 0 && !ticketsLoading) {
      setTicketsLoading(true)
      supportApi.listSupportTickets({ tenantId, pageSize: 100 })
        .then((res) => setTickets(res.tickets))
        .catch(() => toast.error('Erro ao carregar tickets de suporte'))
        .finally(() => setTicketsLoading(false))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, tenantId])

  // Reseta os dados dependentes de tenant ao trocar de lead, pra não vazar
  // dados do cliente anterior por uma fração de segundo.
  useEffect(() => {
    setDashboard(null)
    setCourts(null)
    setTenantUsers([])
    setTickets([])
    setExpandedTicketId(null)
  }, [lead?.id])

  async function handleDeleteCourt(court: superAdminApi.TenantCourt) {
    if (!tenantId) return
    if (!window.confirm(`Excluir a quadra "${court.name}"? Agendamentos e histórico continuam preservados.`)) return
    setDeletingCourtId(court.id)
    try {
      await superAdminApi.deleteTenantCourt(tenantId, court.id)
      setCourts((prev) => prev?.filter((c) => c.id !== court.id) ?? null)
      setDashboard((prev) => prev ? { ...prev, courts: { active: prev.courts.active - (court.active ? 1 : 0), total: prev.courts.total - 1 } } : prev)
      toast.success('Quadra excluída')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir quadra')
    } finally {
      setDeletingCourtId(null)
    }
  }

  async function handleResetPassword(user: TenantUser) {
    const password = resetDrafts[user.id]?.trim()
    if (!password || password.length < 6) {
      toast.error('Senha precisa ter pelo menos 6 caracteres')
      return
    }
    setResettingId(user.id)
    try {
      await superAdminApi.updateUser(user.id, { password })
      toast.success(`Senha de ${user.name} redefinida`)
      setResetDrafts((d) => ({ ...d, [user.id]: '' }))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao redefinir senha')
    } finally {
      setResettingId(null)
    }
  }

  async function toggleTicket(ticket: supportApi.SupportTicket) {
    if (expandedTicketId === ticket.id) { setExpandedTicketId(null); return }
    setExpandedTicketId(ticket.id)
    if (!ticketMessages[ticket.id]) {
      try {
        const messages = await supportApi.listAdminTicketMessages(ticket.id)
        setTicketMessages((m) => ({ ...m, [ticket.id]: messages }))
      } catch {
        toast.error('Erro ao carregar mensagens do ticket')
      }
    }
  }

  async function handleCreateContract() {
    if (!lead) return
    setBusy(true)
    try {
      const { lead: updated } = await pipelineApi.createLeadContract(lead.id)
      onUpdated(updated)
      toast.success('Contrato criado e vinculado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao criar contrato')
    } finally {
      setBusy(false)
    }
  }

  async function handleSendContract() {
    if (!lead?.contractId) return
    setBusy(true)
    try {
      await contractsApi.sendContract(lead.contractId)
      await contractsApi.downloadContractPdf(lead.contractId, `contrato-${lead.arenaName}.pdf`)
      onUpdated(await pipelineApi.getLead(lead.id))
      toast.success('Contrato enviado para assinatura e baixado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao enviar contrato')
    } finally {
      setBusy(false)
    }
  }

  async function handleDownloadContract() {
    if (!lead?.contractId) return
    try {
      await contractsApi.downloadContractPdf(lead.contractId, `contrato-${lead.arenaName}.pdf`)
    } catch {
      toast.error('Erro ao baixar PDF')
    }
  }

  async function handleMarkSigned() {
    if (!lead?.contractId) return
    setBusy(true)
    try {
      await contractsApi.markContractSigned(lead.contractId)
      onUpdated(await pipelineApi.getLead(lead.id))
      toast.success('Contrato marcado como assinado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao marcar como assinado')
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleContractActive(activate: boolean) {
    if (!lead?.contractId) return
    if (!activate && !window.confirm('Inativar este contrato? Ele deixa de valer para novos envios, mas o histórico é mantido e pode ser reativado.')) return
    setBusy(true)
    try {
      if (activate) await contractsApi.reactivateContract(lead.contractId)
      else await contractsApi.deactivateContract(lead.contractId)
      onUpdated(await pipelineApi.getLead(lead.id))
      toast.success(activate ? 'Contrato reativado' : 'Contrato inativado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao alterar o contrato')
    } finally {
      setBusy(false)
    }
  }

  if (!lead) return null

  const openTickets = tickets.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length
  const resolvedTickets = tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length

  return (
    <div className={cn('fixed inset-0 z-50 transition-opacity duration-300', open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none')}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div
        className={cn(
          'absolute right-0 top-0 h-full w-full sm:w-[560px] bg-white dark:bg-gray-900 shadow-2xl flex flex-col transition-transform duration-300 ease-out',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className={cn('w-2 h-2 rounded-full', lead.tenant?.active ? 'bg-green-500' : 'bg-gray-400')} />
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {lead.tenant?.active ? 'Arena ativa' : 'Arena inativa'}
                </span>
              </div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 truncate mt-0.5">{lead.arenaName}</h2>
              <p className="text-xs text-gray-400 mt-0.5">{lead.contactName}</p>
            </div>
            <button onClick={onClose} className="shrink-0 rounded-lg p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800">
              <X size={20} />
            </button>
          </div>

          <div className="flex gap-1 mt-4 overflow-x-auto scroll-x">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  'shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                  tab === t.key ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tab === 'overview' && (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <InfoRow icon={<Mail size={14} className="text-gray-400" />}>
                  <a href={`mailto:${lead.email}`} className="hover:text-orange-600">{lead.email}</a>
                </InfoRow>
                <InfoRow icon={<Phone size={14} className="text-gray-400" />}>
                  <span>{lead.phone}</span>
                  <button onClick={() => copyText(lead.phone, 'Telefone')} className="text-gray-400 hover:text-orange-600" title="Copiar telefone">
                    <Copy size={12} />
                  </button>
                </InfoRow>
                {lead.address && (
                  <InfoRow icon={<MapPin size={14} className="text-gray-400 shrink-0" />}><span>{lead.address}</span></InfoRow>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Nome do dono" value={lead.ownerName ?? ''} />
                <Field label="Razão social" value={lead.legalName ?? ''} />
                <Field label="Telefone 2" value={lead.phone2 ?? ''} />
                <Field label="CNPJ" value={lead.document ?? ''} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Mensalidade (MRR)" value={formatCurrency(Number(lead.mrrValue))} />
                <Field label="Taxa de implantação" value={formatCurrency(Number(lead.setupFee))} />
              </div>

              <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1">Arena / Tenant</p>
                {lead.tenant ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={cn('w-2 h-2 rounded-full', lead.tenant.active ? 'bg-green-500' : 'bg-gray-400')} />
                      <span className="text-sm text-gray-800 dark:text-gray-200">{lead.tenant.name}</span>
                    </div>
                    <a href="/superadmin/tenants" className="text-xs text-orange-600 hover:text-orange-700 inline-flex items-center gap-1">
                      Ver tenant <ExternalLink size={11} />
                    </a>
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">Ainda não convertido em arena/tenant</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs text-gray-400">
                <div>
                  <p className="uppercase tracking-wide">Cadastrado em</p>
                  <p className="text-gray-600 dark:text-gray-300 mt-0.5">{new Date(lead.createdAt).toLocaleDateString('pt-BR')}</p>
                </div>
                <div>
                  <p className="uppercase tracking-wide">Última atualização</p>
                  <p className="text-gray-600 dark:text-gray-300 mt-0.5">{new Date(lead.updatedAt).toLocaleDateString('pt-BR')}</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'dashboard' && (
            !tenantId ? (
              <p className="text-sm text-gray-400 text-center py-8">Este cliente ainda não tem uma arena criada.</p>
            ) : dashboardLoading || !dashboard ? (
              <div className="flex justify-center py-8"><Spinner size="md" /></div>
            ) : (
              <div className="flex flex-col gap-3">
                <StatCard
                  icon={<LayoutGrid size={14} />}
                  label="Quadras"
                  value={String(dashboard.courts.active)}
                  sub={`${dashboard.courts.total} cadastrada(s) no total`}
                />

                {courts && courts.length > 0 && (
                  <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-3 flex flex-col gap-2">
                    <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Gerenciar quadras</p>
                    {courts.map((court) => (
                      <div key={court.id} className="flex items-center justify-between gap-2 py-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={cn('w-2 h-2 rounded-full shrink-0', court.active ? 'bg-green-500' : 'bg-gray-400')} />
                          <span className="text-sm text-gray-700 dark:text-gray-200 truncate">{court.name}</span>
                          {!court.active && (
                            <span className="text-[10px] text-gray-500 bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded-full shrink-0">Inativa</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteCourt(court)}
                          disabled={deletingCourtId === court.id}
                          title="Excluir quadra"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50 shrink-0"
                        >
                          {deletingCourtId === court.id ? <Spinner size="sm" /> : <Trash2 size={13} />}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <StatCard
                  icon={<CalendarDays size={14} />}
                  label="Agendamentos"
                  value={String(dashboard.bookings.total)}
                  sub={`${dashboard.bookings.thisMonth} este mês`}
                />
                <StatCard
                  icon={<Beer size={14} />}
                  label="Bar"
                  value={formatCurrency(dashboard.bar.revenueTotal)}
                  sub={`${dashboard.bar.ordersTotal} comanda(s) no total`}
                />
              </div>
            )
          )}

          {tab === 'contract' && (
            <div className="flex flex-col gap-4">
              {!lead.contract ? (
                <>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Nenhum contrato vinculado ainda. Ele será criado a partir dos dados de contato do briefing ({lead.contactName}, {lead.email}).
                  </p>
                  <Button onClick={handleCreateContract} loading={busy} className="self-start">
                    <FileText size={16} /> Criar contrato
                  </Button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-sm">
                    {lead.contract.status === 'SIGNED' ? (
                      <CheckCircle2 size={16} className="text-green-600" />
                    ) : (
                      <FileText size={16} className="text-gray-400" />
                    )}
                    <span className={lead.contract.status === 'SIGNED' ? 'text-green-700 font-medium' : 'text-gray-700 dark:text-gray-300'}>
                      {CONTRACT_STATUS_LABEL[lead.contract.status] ?? lead.contract.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={handleDownloadContract}>
                      <Download size={14} /> Baixar PDF
                    </Button>
                    {lead.contract.status === 'DRAFT' && (
                      <Button size="sm" onClick={handleSendContract} loading={busy}>
                        <Send size={14} /> Enviar p/ assinatura
                      </Button>
                    )}
                    {(lead.contract.status === 'DRAFT' || lead.contract.status === 'SENT') && (
                      <Button variant="secondary" size="sm" onClick={handleMarkSigned} loading={busy}>
                        <CheckCircle2 size={14} /> Marcar como assinado
                      </Button>
                    )}
                    {lead.contract.status === 'CANCELLED' ? (
                      <Button variant="secondary" size="sm" onClick={() => handleToggleContractActive(true)} loading={busy}>
                        Reativar contrato
                      </Button>
                    ) : (
                      <Button variant="secondary" size="sm" onClick={() => handleToggleContractActive(false)} loading={busy}>
                        Inativar contrato
                      </Button>
                    )}
                    {lead.contract.signUrl && lead.contract.status === 'SENT' && (
                      <a href={lead.contract.signUrl} target="_blank" rel="noreferrer" className="text-xs text-orange-600 hover:text-orange-700 self-center">
                        Ver link de assinatura
                      </a>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'briefing' && (
            <div className="flex flex-col gap-3">
              {briefingLoading ? (
                <div className="flex justify-center py-8"><Spinner size="md" /></div>
              ) : briefingResponses.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">Este cliente ainda não respondeu nenhum briefing.</p>
              ) : (
                buildBriefingSections(briefingResponses, briefingTemplates).map((section) => (
                  <div key={section.responseId} className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
                    <div className="flex items-center justify-between mb-2 gap-2">
                      <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                        {section.type === 'CADASTRO' ? 'Cadastro' : 'Técnico'} — {section.templateName}
                      </span>
                      <span className="text-xs text-gray-400 shrink-0">{new Date(section.submittedAt).toLocaleDateString('pt-BR')}</span>
                    </div>
                    {section.items.length === 0 ? (
                      <p className="text-xs text-gray-400">Nenhuma resposta registrada neste envio.</p>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {section.items.map((item) => (
                          <div key={item.fieldId} className="text-sm">
                            <span className="text-gray-500 dark:text-gray-400">{item.label}: </span>
                            <span className="text-gray-800 dark:text-gray-200">{item.display}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'users' && (
            !tenantId ? (
              <p className="text-sm text-gray-400 text-center py-8">Este cliente ainda não tem uma arena criada.</p>
            ) : usersLoading ? (
              <div className="flex justify-center py-8"><Spinner size="md" /></div>
            ) : tenantUsers.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-8">Nenhum usuário cadastrado nesta arena.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {tenantUsers.map((u) => (
                  <div key={u.id} className="rounded-xl border border-gray-200 dark:border-gray-700 p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{u.name}</p>
                        <p className="text-xs text-gray-400 truncate">{u.email}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500">
                          {u.role === 'ADMIN' ? 'Admin' : 'Operador'}
                        </span>
                        <span className={cn('text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full', u.active ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-200 text-gray-500 dark:bg-gray-700')}>
                          {u.active ? 'Ativo' : 'Inativo'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showPassword[u.id] ? 'text' : 'password'}
                          value={resetDrafts[u.id] ?? ''}
                          onChange={(e) => setResetDrafts((d) => ({ ...d, [u.id]: e.target.value }))}
                          placeholder="Nova senha (mín. 6 caracteres)"
                          className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-1.5 pr-9 text-sm text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => ({ ...s, [u.id]: !s[u.id] }))}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                          tabIndex={-1}
                        >
                          {showPassword[u.id] ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => handleResetPassword(u)} loading={resettingId === u.id}>
                        <KeyRound size={13} /> Redefinir
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'support' && (
            !tenantId ? (
              <p className="text-sm text-gray-400 text-center py-8">Este cliente ainda não tem uma arena criada.</p>
            ) : ticketsLoading ? (
              <div className="flex justify-center py-8"><Spinner size="md" /></div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-3">
                  <StatCard icon={<LifeBuoy size={14} />} label="Em aberto" value={String(openTickets)} />
                  <StatCard icon={<CheckCircle2 size={14} />} label="Resolvidos" value={String(resolvedTickets)} />
                </div>

                {tickets.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-8">Nenhum ticket de suporte enviado por este cliente.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {tickets.map((t) => (
                      <div key={t.id} className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                        <button
                          onClick={() => toggleTicket(t)}
                          className="w-full flex items-center justify-between gap-2 p-3 text-left hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{t.title}</p>
                            <p className="text-xs text-gray-400">{new Date(t.createdAt).toLocaleDateString('pt-BR')}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={cn('text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full', TICKET_STATUS_COLOR[t.status])}>
                              {TICKET_STATUS_LABEL[t.status] ?? t.status}
                            </span>
                            {expandedTicketId === t.id ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
                          </div>
                        </button>
                        {expandedTicketId === t.id && (
                          <div className="border-t border-gray-100 dark:border-gray-800 p-3 flex flex-col gap-2 bg-gray-50 dark:bg-gray-800/40">
                            <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{t.description}</p>
                            {ticketMessages[t.id] === undefined ? (
                              <div className="flex justify-center py-2"><Spinner size="sm" /></div>
                            ) : ticketMessages[t.id].length === 0 ? (
                              <p className="text-xs text-gray-400">Nenhum comentário nesta conversa ainda.</p>
                            ) : (
                              <div className="flex flex-col gap-2 pt-2 border-t border-gray-200 dark:border-gray-700">
                                {ticketMessages[t.id].map((m) => (
                                  <div key={m.id} className={cn('text-sm rounded-lg px-3 py-2', m.authorType === 'SUPPORT' ? 'bg-orange-50 dark:bg-orange-900/10 self-end' : 'bg-white dark:bg-gray-900')}>
                                    <p className="text-[11px] font-semibold text-gray-500 mb-0.5">{m.authorName ?? (m.authorType === 'SUPPORT' ? 'Suporte MK' : 'Cliente')}</p>
                                    <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{m.body}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  )
}
