import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  X, Mail, Phone, MapPin, FileText as DocIcon, Copy, Pencil, Archive, ArchiveRestore,
  ExternalLink, Settings, FileText, Send, Download, CheckCircle2, Clock, Zap,
} from 'lucide-react'
import { cn } from '../../../utils/cn'
import { Button } from '../../../components/ui/Button'
import { Spinner } from '../../../components/ui/Spinner'
import { PipelineLead, StageConfig, STAGE_LABELS } from '../../../types/pipeline'
import { formatCurrency } from '../../../utils/format'
import { errMsg } from '../../../utils/apiError'
import * as pipelineApi from '../../../api/pipeline.api'
import * as contractsApi from '../../../api/contracts.api'
import * as briefingApi from '../../../api/briefing.api'

type Tab = 'overview' | 'config' | 'briefing' | 'contract' | 'followup'

const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Visão geral' },
  { key: 'config', label: 'Configuração' },
  { key: 'briefing', label: 'Briefing' },
  { key: 'contract', label: 'Contrato' },
  { key: 'followup', label: 'Follow-up' },
]

const CONTRACT_STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Rascunho — ainda não enviado',
  SENT: 'Enviado — aguardando assinatura do cliente',
  SIGNED: 'Assinado',
  CANCELLED: 'Cancelado',
}

const FOLLOWUP_MILESTONES: { day: 3 | 7 | 10 | 15; field: keyof PipelineLead; label: string }[] = [
  { day: 3, field: 'followUp3At', label: 'Follow-up de 3 dias' },
  { day: 7, field: 'followUp7At', label: 'Follow-up de 7 dias' },
  { day: 10, field: 'followUp10At', label: 'Follow-up de 10 dias' },
  { day: 15, field: 'followUp15At', label: 'Follow-up de 15 dias' },
]

function timeSince(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime()
  const days = Math.floor(ms / 86_400_000)
  if (days <= 0) {
    const hours = Math.floor(ms / 3_600_000)
    return hours <= 0 ? 'agora há pouco' : `há ${hours}h`
  }
  return days === 1 ? 'há 1 dia' : `há ${days} dias`
}

function copyText(text: string, label: string) {
  navigator.clipboard.writeText(text)
    .then(() => toast.success(`${label} copiado`))
    .catch(() => toast.error('Não foi possível copiar'))
}

// Resumo legível de uma resposta de briefing. Os 4 tipos especiais
// (COURTS_LIST/BUSINESS_HOURS/PAYMENT_FEES/BAR_PRODUCTS) viram um bloco
// estruturado que alimenta o provisionamento — aqui só mostramos a contagem,
// o detalhe completo aparece na aba Configuração ao pré-popular o form.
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
    // Agrupa por seção (Cadastro primeiro, depois Técnico) — dentro de cada
    // uma, mantém a ordem mais recente primeiro (já vem assim do backend).
    .sort((a, b) => (a.type === b.type ? 0 : a.type === 'CADASTRO' ? -1 : 1))
}

function hasTecnicoResponse(responses: briefingApi.BriefingResponse[]): boolean {
  return responses.some((r) => r.type === 'TECNICO')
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

export function LeadDetailDrawer({ leadId, open, stages, onClose, onEdit, onUpdated }: {
  leadId: string | null
  open: boolean
  stages: StageConfig[]
  onClose: () => void
  onEdit: (lead: PipelineLead) => void
  onUpdated: (lead: PipelineLead) => void
}) {
  const navigate = useNavigate()
  const [lead, setLead] = useState<PipelineLead | null>(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<Tab>('overview')
  const [busy, setBusy] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const [briefingResponses, setBriefingResponses] = useState<briefingApi.BriefingResponse[]>([])
  const [briefingTemplates, setBriefingTemplates] = useState<Record<string, briefingApi.BriefingTemplate>>({})
  const [briefingLoading, setBriefingLoading] = useState(false)

  useEffect(() => {
    if (!leadId) return
    setLoading(true)
    setTab('overview')
    pipelineApi.getLead(leadId)
      .then(setLead)
      .catch(() => toast.error('Erro ao carregar detalhes do lead'))
      .finally(() => setLoading(false))
  }, [leadId])

  // Respostas do briefing já enviadas pelo lead (resumo na aba Briefing).
  useEffect(() => {
    if (!lead?.id) {
      setBriefingResponses([])
      setBriefingTemplates({})
      return
    }
    setBriefingLoading(true)
    briefingApi.getLeadResponses(lead.id)
      .then(async (responses) => {
        setBriefingResponses(responses)
        const templateIds = [...new Set(responses.map((r) => r.templateId))]
        const templates = await Promise.all(
          templateIds.map((id) => briefingApi.getTemplate(id).catch(() => null)),
        )
        const map: Record<string, briefingApi.BriefingTemplate> = {}
        templates.forEach((t) => { if (t) map[t.id] = t })
        setBriefingTemplates(map)
      })
      .catch(() => { /* resumo é opcional — falha aqui não deve travar o drawer */ })
      .finally(() => setBriefingLoading(false))
  }, [lead?.id])

  function apply(updated: PipelineLead) {
    setLead(updated)
    onUpdated(updated)
  }

  async function handleArchiveToggle() {
    if (!lead) return
    setBusy(true)
    try {
      apply(await pipelineApi.archiveLead(lead.id, !lead.archived))
      toast.success(lead.archived ? 'Lead reativado' : 'Lead arquivado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar')
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleFollowUp(milestone: 3 | 7 | 10 | 15, done: boolean) {
    if (!lead) return
    setBusy(true)
    try {
      apply(await pipelineApi.toggleFollowUp(lead.id, milestone, done))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar follow-up')
    } finally {
      setBusy(false)
    }
  }

  async function handleCopyBriefingLink() {
    if (!lead) return
    setLinkBusy(true)
    try {
      const { url } = await briefingApi.generateBriefingLink(lead.id)
      await navigator.clipboard.writeText(url)
      toast.success('Link do briefing copiado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao gerar link do briefing')
    } finally {
      setLinkBusy(false)
    }
  }

  async function handleAutoConfigure() {
    if (!lead) return
    setBusy(true)
    try {
      const result = await pipelineApi.autoConfigure(lead.id)
      apply(result.lead)
      if (result.generatedPasswords.length > 0) {
        const text = result.generatedPasswords.map((u) => `${u.name} <${u.email}> — senha: ${u.password}`).join('\n')
        await navigator.clipboard.writeText(text).catch(() => {})
        toast.success('Arena provisionada — senhas dos usuários extras copiadas para a área de transferência')
      } else {
        toast.success('Arena provisionada com sucesso')
      }
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao provisionar a arena — corrija manualmente na tela de Configuração')
    } finally {
      setBusy(false)
    }
  }

  async function handleCreateTenant() {
    if (!lead) return
    setBusy(true)
    try {
      apply(await pipelineApi.createTenantFromLead(lead.id))
      toast.success('Arena criada — um usuário de suporte MK já foi configurado automaticamente')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao criar a arena')
    } finally {
      setBusy(false)
    }
  }

  async function handleCreateContract() {
    if (!lead) return
    setBusy(true)
    try {
      const { lead: updated } = await pipelineApi.createLeadContract(lead.id)
      apply(updated)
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
      apply(await pipelineApi.getLead(lead.id))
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
      apply(await pipelineApi.getLead(lead.id))
      toast.success('Contrato marcado como assinado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao marcar como assinado')
    } finally {
      setBusy(false)
    }
  }

  const stageConfig = lead ? stages.find((s) => s.stageKey === lead.stage) : undefined
  const stageColor = stageConfig?.color ?? '#ef4444'

  return (
    <div className={cn('fixed inset-0 z-50 transition-opacity duration-300', open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none')}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div
        className={cn(
          'absolute right-0 top-0 h-full w-full sm:w-[560px] bg-white dark:bg-gray-900 shadow-2xl flex flex-col transition-transform duration-300 ease-out',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        {loading || !lead ? (
          <div className="flex-1 flex items-center justify-center">
            <Spinner size="md" />
          </div>
        ) : (
          <>
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: stageColor }} />
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{STAGE_LABELS[lead.stage] ?? stageConfig?.label ?? lead.stage}</span>
                  </div>
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 truncate mt-0.5">{lead.arenaName}</h2>
                  <p className="text-xs text-gray-400 mt-0.5">Nesta etapa {timeSince(lead.stageChangedAt)}</p>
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
                    {lead.document && (
                      <InfoRow icon={<DocIcon size={14} className="text-gray-400" />}><span>{lead.document}</span></InfoRow>
                    )}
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
                        <Link to="/superadmin/tenants" className="text-xs text-orange-600 hover:text-orange-700 inline-flex items-center gap-1">
                          Ver tenant <ExternalLink size={11} />
                        </Link>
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

                  <div className="flex gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                    <Button variant="secondary" size="sm" onClick={() => onEdit(lead)}>
                      <Pencil size={14} /> Editar cadastro
                    </Button>
                    <Button variant="secondary" size="sm" onClick={handleArchiveToggle} loading={busy}>
                      {lead.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                      {lead.archived ? 'Reativar' : 'Arquivar'}
                    </Button>
                  </div>
                </div>
              )}

              {tab === 'config' && (
                <div className="flex flex-col gap-4">
                  {hasTecnicoResponse(briefingResponses) && (
                    <div className="rounded-xl border border-dashed border-orange-300 bg-orange-50 dark:bg-orange-900/10 p-4 flex flex-col gap-3">
                      <p className="text-sm text-gray-700 dark:text-gray-300">
                        Ficha técnica preenchida — provisiona quadras, horários, taxas e produtos do bar automaticamente a partir dela, direto por aqui (sem precisar voltar ao quadro do Pipe).
                      </p>
                      <Button size="sm" onClick={handleAutoConfigure} loading={busy} className="self-start">
                        <Zap size={14} /> Auto configuração
                      </Button>
                    </div>
                  )}
                  {lead.tenantId && lead.tenant ? (
                    <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex flex-col gap-3">
                      <div className="flex items-center gap-2">
                        <span className={cn('w-2 h-2 rounded-full', lead.tenant.active ? 'bg-green-500' : 'bg-gray-400')} />
                        <span className="text-sm font-medium text-gray-800 dark:text-gray-200">{lead.tenant.name}</span>
                        <span className="text-xs text-gray-400">{lead.tenant.active ? 'ativo' : 'inativo'}</span>
                      </div>
                      <p className="text-xs text-gray-500">Quadras, horários, taxas de pagamento e produtos do bar já foram configurados no provisionamento desta arena.</p>
                      <Button variant="secondary" size="sm" onClick={() => navigate(`/superadmin/pipeline/${lead.id}/configurar`)} className="self-start">
                        <Settings size={14} /> Reconfigurar
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="rounded-xl border border-dashed border-blue-300 bg-blue-50 dark:bg-blue-900/10 p-4 flex flex-col gap-3">
                        <p className="text-sm text-gray-700 dark:text-gray-300">
                          Cria a arena com nome, e-mail e telefone já coletados no briefing de Cadastro. Um usuário de suporte MK é configurado automaticamente — não precisa informar admin agora.
                        </p>
                        <Button size="sm" onClick={handleCreateTenant} loading={busy} className="self-start">
                          <Settings size={14} /> Criar tenant
                        </Button>
                      </div>
                      {lead.contract?.status === 'SIGNED' ? (
                        <div className="rounded-xl border border-dashed border-orange-300 bg-orange-50 dark:bg-orange-900/10 p-4 flex flex-col gap-3">
                          <p className="text-sm text-gray-700 dark:text-gray-300">Contrato assinado — quando quiser, configure quadras, horários e taxas direto (também cria a arena, se ainda não existir).</p>
                          <Button variant="secondary" size="sm" onClick={() => navigate(`/superadmin/pipeline/${lead.id}/configurar`)} className="self-start">
                            <Settings size={14} /> Configurar tudo agora
                          </Button>
                        </div>
                      ) : (
                        <p className="text-sm text-gray-400">Assine o contrato (aba Contrato) para liberar a configuração técnica completa.</p>
                      )}
                    </>
                  )}
                </div>
              )}

              {tab === 'briefing' && (
                <div className="flex flex-col gap-5">
                  <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-3 flex flex-col gap-2">
                    <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Link público do briefing</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Envie este link para o cliente preencher o cadastro e o briefing técnico da arena.
                    </p>
                    <Button variant="secondary" size="sm" onClick={handleCopyBriefingLink} loading={linkBusy} className="self-start">
                      <Copy size={14} /> Copiar link do briefing
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Nome da arena" value={lead.arenaName} />
                    <Field label="Nome do contato" value={lead.contactName} />
                    <Field label="Email" value={lead.email} />
                    <Field label="Telefone" value={lead.phone} />
                    <Field label="CPF/CNPJ" value={lead.document ?? ''} />
                    <Field label="Endereço" value={lead.address ?? ''} />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Notas do cadastro</p>
                    <p className="text-sm text-gray-800 dark:text-gray-200 mt-1 whitespace-pre-wrap">{lead.notes || 'Nenhuma nota registrada'}</p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => onEdit(lead)} className="self-start">
                    <Pencil size={14} /> Editar briefing
                  </Button>

                  <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-col gap-3">
                    <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Respostas enviadas pelo cliente</p>
                    {briefingLoading ? (
                      <div className="flex justify-center py-4"><Spinner size="sm" /></div>
                    ) : briefingResponses.length === 0 ? (
                      <p className="text-sm text-gray-400">O cliente ainda não respondeu nenhum briefing por este link.</p>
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
                </div>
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

              {tab === 'followup' && (
                <div className="flex flex-col gap-3">
                  {!lead.deliveredAt && (
                    <p className="text-sm text-gray-400">O acompanhamento de follow-up começa a partir da entrega da arena.</p>
                  )}
                  {FOLLOWUP_MILESTONES.map(({ day, field, label }) => {
                    const value = lead[field] as string | null
                    const done = Boolean(value)
                    return (
                      <button
                        key={day}
                        onClick={() => handleToggleFollowUp(day, !done)}
                        disabled={!lead.deliveredAt || busy}
                        className={cn(
                          'flex items-center justify-between rounded-xl border p-3 text-left transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
                          done ? 'border-green-200 bg-green-50 dark:bg-green-900/10' : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800',
                        )}
                      >
                        <div className="flex items-center gap-2">
                          {done ? <CheckCircle2 size={16} className="text-green-600" /> : <Clock size={16} className="text-gray-400" />}
                          <span className="text-sm text-gray-800 dark:text-gray-200">{label}</span>
                        </div>
                        <span className="text-xs text-gray-400">{done && value ? new Date(value).toLocaleDateString('pt-BR') : 'pendente'}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
