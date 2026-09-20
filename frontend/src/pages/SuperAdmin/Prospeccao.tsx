import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Search, Target, Plus, X, MessageCircle, Star, Globe, Check, Upload, AlertTriangle, Download, StickyNote } from 'lucide-react'
import { SuperAdminLayout } from './SuperAdminLayout'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { cn } from '../../utils/cn'
import { errMsg } from '../../utils/apiError'
import * as leadApi from '../../api/lead.api'
import type { Lead, Nicho, StatusContato, StatusSite, ImportLeadRow, Responsavel, Quota, BuscaRecente } from '../../api/lead.api'

const SITE_LABEL: Record<StatusSite, string> = {
  sem_nada: 'Sem nada',
  redireciona_rede: 'Redireciona p/ rede',
  so_link_rede: 'Só link de rede',
  site_proprio: 'Site próprio',
}
const SITE_COLOR: Record<StatusSite, string> = {
  sem_nada: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  redireciona_rede: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  so_link_rede: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  site_proprio: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
}
// "https://www.instagram.com/arena.x/?hl=pt" -> "@arena.x"
function instagramLabel(url: string): string {
  const m = url.match(/instagram\.com\/([^/?#]+)/i)
  return m ? `@${m[1]}` : url
}

const RESPONSAVEL_OPTIONS: Responsavel[] = ['Max', 'Jean']

function diasLabel(d: number): string {
  return d === 0 ? 'hoje' : d === 1 ? 'há 1 dia' : `há ${d} dias`
}

const SITE_OPTIONS: StatusSite[] = ['sem_nada', 'redireciona_rede', 'so_link_rede', 'site_proprio']

const CONTATO_LABEL: Record<StatusContato, string> = {
  nao_contatado: 'Não contatado', contatado: 'Contatado', negociando: 'Negociando', fechado: 'Fechado', recusado: 'Recusado',
}
const CONTATO_COLOR: Record<StatusContato, string> = {
  nao_contatado: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
  contatado: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  negociando: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  fechado: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  recusado: 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400',
}
const CONTATO_OPTIONS: StatusContato[] = ['nao_contatado', 'contatado', 'negociando', 'fechado', 'recusado']

const selectClass = 'text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 px-3 py-2.5 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30'
const inputClass = 'w-full text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 px-3 py-2.5 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30'

function whatsappLink(lead: Lead): string | null {
  if (!lead.whatsapp) return null
  const digits = lead.whatsapp.replace(/\D/g, '')
  if (!digits) return null
  const msg = `Olá! Encontrei a ${lead.arenaName} no Google e queria conversar rapidinho sobre a presença digital de vocês. Posso falar com o responsável?`
  return `https://wa.me/${digits.startsWith('55') ? digits : `55${digits}`}?text=${encodeURIComponent(msg)}`
}

type PreviewRow = ImportLeadRow & { include: boolean }

// Prévia da planilha importada — lista editável antes de confirmar. Linhas
// com problema (sem nome da arena ou WhatsApp) vêm desmarcadas por padrão,
// mas o usuário pode corrigir o campo na hora e marcar pra incluir.
function ImportPreviewModal({
  open, rows, totalRows, truncated, onClose, onConfirm, confirming,
}: {
  open: boolean
  rows: PreviewRow[]
  totalRows: number
  truncated: boolean
  onClose: () => void
  onConfirm: (rows: PreviewRow[]) => void
  confirming: boolean
}) {
  const [edited, setEdited] = useState<PreviewRow[]>(rows)

  useEffect(() => { setEdited(rows) }, [rows])

  function updateRow(idx: number, patch: Partial<PreviewRow>) {
    setEdited((prev) => prev.map((r, i) => {
      if (i !== idx) return r
      const next = { ...r, ...patch }
      const warnings: string[] = []
      if (!next.arenaName.trim()) warnings.push('Nome não encontrado')
      if (!next.whatsapp.trim()) warnings.push('WhatsApp não encontrado')
      return { ...next, warnings }
    }))
  }

  const includedCount = edited.filter((r) => r.include).length

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Importar planilha de leads"
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={confirming}>Cancelar</Button>
          <Button onClick={() => onConfirm(edited)} loading={confirming} disabled={includedCount === 0}>
            Importar {includedCount} contato(s)
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {totalRows} linha(s) encontrada(s){truncated ? ' (limitado às primeiras 5000)' : ''}. Linhas com aviso vêm
          desmarcadas — corrija o campo ou desmarque a linha pra pular na importação. Duplicados por WhatsApp (já
          cadastrados, ou repetidos na própria planilha) são ignorados automaticamente.
        </p>

        <div className="max-h-[55vh] overflow-y-auto border border-gray-100 dark:border-gray-800 rounded-lg">
          <table className="w-full">
            <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800">
              <tr>
                {['', 'Negócio', 'WhatsApp', 'Cidade/UF', 'Contato', ''].map((h) => (
                  <th key={h} className="text-left px-2 py-2 text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {edited.map((row, i) => (
                <tr key={i} className="border-t border-gray-50 dark:border-gray-800">
                  <td className="px-2 py-1.5">
                    <input
                      type="checkbox"
                      checked={row.include}
                      onChange={(e) => updateRow(i, { include: e.target.checked })}
                      className="w-4 h-4 rounded accent-orange-500"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={row.arenaName}
                      onChange={(e) => updateRow(i, { arenaName: e.target.value })}
                      className="w-40 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1 text-xs text-gray-900 dark:text-gray-100 focus:border-orange-400 outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={row.whatsapp}
                      onChange={(e) => updateRow(i, { whatsapp: e.target.value })}
                      className="w-32 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1 text-xs text-gray-900 dark:text-gray-100 focus:border-orange-400 outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    {[row.city, row.state].filter(Boolean).join(' - ') || '—'}
                  </td>
                  <td className="px-2 py-1.5 text-xs text-gray-500 dark:text-gray-400 max-w-[140px] truncate" title={row.contactName ?? ''}>
                    {row.contactName ?? '—'}
                  </td>
                  <td className="px-2 py-1.5">
                    {row.warnings.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400" title={row.warnings.join(', ')}>
                        <AlertTriangle size={11} /> {row.warnings.join(', ')}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  )
}

export default function ProspeccaoPage() {
  const [nichos, setNichos] = useState<Nicho[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [loadingNichos, setLoadingNichos] = useState(true)
  const [leads, setLeads] = useState<Lead[]>([])
  const [loadingLeads, setLoadingLeads] = useState(false)

  const [creating, setCreating] = useState(false)
  const [newNome, setNewNome] = useState('')
  const [deletingNicho, setDeletingNicho] = useState<Nicho | null>(null)

  const [cidades, setCidades] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [siteFilter, setSiteFilter] = useState<StatusSite | ''>('')
  const [contatoFilter, setContatoFilter] = useState<StatusContato | ''>('')
  const [responsavelFilter, setResponsavelFilter] = useState<Responsavel | 'nenhum' | ''>('')
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [quota, setQuota] = useState<Quota | null>(null)
  const [repetidas, setRepetidas] = useState<BuscaRecente[] | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkStatus, setBulkStatus] = useState<StatusContato>('contatado')
  const [bulkResponsavel, setBulkResponsavel] = useState<Responsavel | ''>('')
  const [applyingBulk, setApplyingBulk] = useState(false)
  const [applyingBulkResp, setApplyingBulkResp] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [editingNotes, setEditingNotes] = useState<{ id: string; text: string } | null>(null)

  const [importing, setImporting] = useState(false)
  const [confirmingImport, setConfirmingImport] = useState(false)
  const [preview, setPreview] = useState<{ rows: PreviewRow[]; totalRows: number; truncated: boolean } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function loadQuota() {
    leadApi.getQuota().then(setQuota).catch(() => {})
  }

  useEffect(() => {
    loadQuota()
    leadApi.listNichos()
      .then((list) => { setNichos(list); setActiveId(list[0]?.id ?? null) })
      .catch(() => toast.error('Erro ao carregar as abas'))
      .finally(() => setLoadingNichos(false))
  }, [])

  async function loadLeads(nichoId: string) {
    setLoadingLeads(true)
    try {
      setLeads(await leadApi.listLeads(nichoId))
    } catch {
      toast.error('Erro ao carregar os leads')
    } finally {
      setLoadingLeads(false)
    }
  }

  useEffect(() => {
    setSiteFilter('')
    setContatoFilter('')
    setResponsavelFilter('')
    setSelected(new Set())
    if (activeId) loadLeads(activeId)
    else setLeads([])
  }, [activeId])

  const active = nichos.find((n) => n.id === activeId) ?? null

  async function handleCreateNicho() {
    const nome = newNome.trim()
    if (!nome) return
    try {
      const nicho = await leadApi.createNicho(nome)
      setNichos((prev) => [...prev, nicho])
      setActiveId(nicho.id)
      setNewNome('')
      setCreating(false)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao criar a aba')
    }
  }

  async function confirmDeleteNicho() {
    if (!deletingNicho) return
    try {
      await leadApi.deleteNicho(deletingNicho.id)
      const rest = nichos.filter((n) => n.id !== deletingNicho.id)
      setNichos(rest)
      if (activeId === deletingNicho.id) setActiveId(rest[0]?.id ?? null)
      toast.success('Aba apagada')
      setDeletingNicho(null)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao apagar a aba')
    }
  }

  // Antes de gastar cota, avisa se nicho+cidade já foi buscado nos últimos 7 dias.
  async function handleBuscar() {
    if (!active || !cidades.trim()) return
    setBuscando(true)
    try {
      const recentes = await leadApi.buscasRecentes(active.id, cidades)
      if (recentes.length > 0) { setRepetidas(recentes); setBuscando(false); return }
    } catch {
      // se a checagem falhar, segue com a busca normal
    }
    await executarBusca()
  }

  async function executarBusca() {
    if (!active) return
    setRepetidas(null)
    setBuscando(true)
    try {
      const r = await leadApi.buscarLeads(active.id, cidades)
      toast.success(`${r.novos} novo(s) lead(s) · ${r.duplicados} já existiam`)
      await loadLeads(active.id)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro na busca')
    } finally {
      loadQuota()
      setBuscando(false)
    }
  }

  async function handleLeadUpdate(lead: Lead, data: Parameters<typeof leadApi.updateLead>[1]) {
    setUpdatingId(lead.id)
    try {
      const updated = await leadApi.updateLead(lead.id, data)
      setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar o lead')
    } finally {
      setUpdatingId(null)
    }
  }

  function handleContatoChange(lead: Lead, status: StatusContato) {
    return handleLeadUpdate(lead, { status })
  }

  async function saveNotes(lead: Lead, text: string) {
    setEditingNotes(null)
    if (text.trim() === (lead.notes ?? '')) return
    await handleLeadUpdate(lead, { notes: text })
  }

  async function handleApplyBulk() {
    if (selected.size === 0) return
    setApplyingBulk(true)
    try {
      const r = await leadApi.bulkUpdateStatus([...selected], bulkStatus)
      toast.success(`${r.updated} lead(s) atualizado(s)`)
      if (active) await loadLeads(active.id)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao aplicar em massa')
    } finally {
      setApplyingBulk(false)
    }
  }

  async function handleApplyBulkResponsavel() {
    if (selected.size === 0) return
    setApplyingBulkResp(true)
    try {
      const r = await leadApi.bulkUpdateResponsavel([...selected], bulkResponsavel || null)
      toast.success(`${r.updated} lead(s) atualizado(s)`)
      if (active) await loadLeads(active.id)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao aplicar em massa')
    } finally {
      setApplyingBulkResp(false)
    }
  }

  async function handleExport() {
    setExporting(true)
    try {
      const blob = await leadApi.exportLeadsCsv({
        nichoId: active?.id,
        statusSite: siteFilter || undefined,
        status: contatoFilter || undefined,
        responsavel: responsavelFilter && responsavelFilter !== 'nenhum' ? responsavelFilter : undefined,
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'leads.csv'
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao exportar')
    } finally {
      setExporting(false)
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImporting(true)
    try {
      const result = await leadApi.importLeadsPreview(file)
      setPreview({
        totalRows: result.totalRows,
        truncated: result.truncated,
        rows: result.rows.map((r) => ({ ...r, include: r.warnings.length === 0 })),
      })
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao ler a planilha')
    } finally {
      setImporting(false)
    }
  }

  async function handleConfirmImport(rows: PreviewRow[]) {
    if (!active) return
    const toImport = rows.filter((r) => r.include && r.arenaName.trim() && r.whatsapp.trim())
    if (toImport.length === 0) { toast.error('Nenhuma linha válida marcada'); return }
    setConfirmingImport(true)
    try {
      const result = await leadApi.importLeads(active.id, toImport)
      toast.success(`${result.created} lead(s) importado(s)${result.skipped > 0 ? ` (${result.skipped} duplicado(s) pulado(s))` : ''}`)
      setPreview(null)
      await loadLeads(active.id)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao importar')
    } finally {
      setConfirmingImport(false)
    }
  }

  const filtered = useMemo(
    () => leads.filter((l) =>
      (!siteFilter || l.statusSite === siteFilter) &&
      (!contatoFilter || l.status === contatoFilter) &&
      (!responsavelFilter || (responsavelFilter === 'nenhum' ? !l.responsavel : l.responsavel === responsavelFilter))),
    [leads, siteFilter, contatoFilter, responsavelFilter],
  )
  const allSelected = filtered.length > 0 && filtered.every((l) => selected.has(l.id))

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(filtered.map((l) => l.id)))
  }
  function toggleOne(id: string) {
    setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }

  return (
    <SuperAdminLayout
      title="Prospecção"
      subtitle="Busque negócios por nicho e cidade e veja quem precisa de um site"
      action={
        <>
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFileChange} />
          <Button variant="secondary" onClick={() => fileInputRef.current?.click()} loading={importing} disabled={!active}>
            <Upload size={15} /> Importar planilha
          </Button>
          <Button variant="secondary" onClick={handleExport} loading={exporting} disabled={!active || filtered.length === 0}>
            <Download size={15} /> Exportar CSV
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {quota && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            <span className={cn('font-semibold', quota.usadas >= quota.limite * 0.9 ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-gray-100')}>
              {quota.usadas.toLocaleString('pt-BR')}
            </span>{' '}de {quota.limite.toLocaleString('pt-BR')} buscas usadas este mês
          </p>
        )}
        {/* Abas por nicho */}
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 dark:border-gray-700 pb-3">
          {loadingNichos ? <Spinner size="sm" /> : nichos.map((n) => (
            <div
              key={n.id}
              className={cn('group inline-flex items-center gap-1 rounded-full border text-sm font-medium transition-colors',
                n.id === activeId ? 'bg-orange-500 border-orange-500 text-white' : 'border-gray-200 dark:border-gray-700 text-gray-500 hover:border-orange-300')}
            >
              <button onClick={() => setActiveId(n.id)} className="pl-3.5 pr-1.5 py-1.5">{n.nome}</button>
              <button
                onClick={() => setDeletingNicho(n)}
                className="pr-2.5 py-1.5 opacity-60 hover:opacity-100"
                title="Apagar aba"
                aria-label={`Apagar aba ${n.nome}`}
              >
                <X size={13} />
              </button>
            </div>
          ))}
          {creating ? (
            <form onSubmit={(e) => { e.preventDefault(); handleCreateNicho() }} className="inline-flex items-center gap-1.5">
              <input
                autoFocus
                value={newNome}
                onChange={(e) => setNewNome(e.target.value)}
                placeholder="Nome do nicho"
                maxLength={80}
                className="text-sm rounded-full border border-orange-300 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 px-3.5 py-1.5 outline-none focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30"
              />
              <button type="submit" className="p-1.5 rounded-full bg-orange-500 text-white" title="Criar aba" aria-label="Criar aba"><Check size={14} /></button>
              <button type="button" onClick={() => { setCreating(false); setNewNome('') }} className="p-1.5 rounded-full text-gray-400 hover:text-gray-600" title="Cancelar" aria-label="Cancelar"><X size={14} /></button>
            </form>
          ) : (
            <button
              onClick={() => setCreating(true)}
              className="inline-flex items-center gap-1 text-sm font-medium px-3.5 py-1.5 rounded-full border border-dashed border-gray-300 dark:border-gray-600 text-gray-500 hover:border-orange-400 hover:text-orange-600"
            >
              <Plus size={14} /> Nova aba
            </button>
          )}
        </div>

        {!active ? (
          !loadingNichos && (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400 dark:text-gray-500">
              <Target size={40} className="opacity-30" />
              <p className="text-sm">Crie uma aba com o nicho que você quer prospectar, por exemplo "Clínica de Estética".</p>
            </div>
          )
        ) : (
          <>
            <form onSubmit={(e) => { e.preventDefault(); handleBuscar() }} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                <input
                  value={cidades}
                  onChange={(e) => setCidades(e.target.value)}
                  placeholder="Cidades separadas por vírgula. Ex: Tubarão, Itajaí - SC"
                  className={cn(inputClass, 'pl-9')}
                />
              </div>
              <button
                type="submit"
                disabled={buscando || !cidades.trim()}
                className="inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white px-5 py-2.5"
              >
                {buscando && <Spinner size="sm" />}{buscando ? 'Buscando...' : 'Buscar'}
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              <select value={siteFilter} onChange={(e) => setSiteFilter(e.target.value as StatusSite | '')} className={selectClass} aria-label="Filtrar por situação do site">
                <option value="">Todas as situações de site</option>
                {SITE_OPTIONS.map((s) => <option key={s} value={s}>{SITE_LABEL[s]}</option>)}
              </select>
              <select value={contatoFilter} onChange={(e) => setContatoFilter(e.target.value as StatusContato | '')} className={selectClass} aria-label="Filtrar por status de contato">
                <option value="">Todos os status de contato</option>
                {CONTATO_OPTIONS.map((s) => <option key={s} value={s}>{CONTATO_LABEL[s]}</option>)}
              </select>
              <select value={responsavelFilter} onChange={(e) => setResponsavelFilter(e.target.value as Responsavel | 'nenhum' | '')} className={selectClass} aria-label="Filtrar por responsável">
                <option value="">Todos os responsáveis</option>
                {RESPONSAVEL_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                <option value="nenhum">Ninguém</option>
              </select>
              <span className="self-center text-xs text-gray-400 dark:text-gray-500">{filtered.length} de {leads.length} leads</span>
            </div>

            {selected.size > 0 && (
              <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-orange-200 dark:border-orange-900/50 bg-orange-50 dark:bg-gray-800 px-4 py-2.5 shadow-sm">
                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{selected.size} selecionado(s)</span>
                <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value as StatusContato)} className={selectClass} aria-label="Status de contato a aplicar">
                  {CONTATO_OPTIONS.map((s) => <option key={s} value={s}>{CONTATO_LABEL[s]}</option>)}
                </select>
                <Button onClick={handleApplyBulk} loading={applyingBulk}>Aplicar status aos selecionados</Button>
                <span className="hidden sm:block h-6 w-px bg-orange-200 dark:bg-gray-600" />
                <select value={bulkResponsavel} onChange={(e) => setBulkResponsavel(e.target.value as Responsavel | '')} className={selectClass} aria-label="Responsável a aplicar">
                  <option value="">Ninguém</option>
                  {RESPONSAVEL_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <Button onClick={handleApplyBulkResponsavel} loading={applyingBulkResp}>Aplicar responsável aos selecionados</Button>
                <button onClick={() => setSelected(new Set())} className="text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">Limpar seleção</button>
              </div>
            )}

            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
              {loadingLeads ? (
                <div className="flex items-center justify-center py-16 gap-3">
                  <Spinner size="md" />
                  <span className="text-sm text-gray-400 dark:text-gray-500">Carregando leads...</span>
                </div>
              ) : filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400 dark:text-gray-500">
                  <Target size={40} className="opacity-30" />
                  <p className="text-sm">{leads.length ? 'Nenhum lead com esses filtros' : 'Nenhum lead nessa aba ainda. Busque por uma ou mais cidades.'}</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800">
                        <th className="pl-5 py-3 w-8">
                          <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Selecionar todos" className="accent-orange-500" />
                        </th>
                        {['Negócio', 'Local', 'Telefone', 'Site', 'Instagram', 'Contato', 'Responsável', 'Notas', ''].map((h) => (
                          <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((l) => {
                        const wa = whatsappLink(l)
                        return (
                          <tr key={l.id} className={cn('border-b border-gray-50 dark:border-gray-800 last:border-0 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors', selected.has(l.id) && 'bg-orange-50/60 dark:bg-gray-800')}>
                            <td className="pl-5 py-4">
                              <input type="checkbox" checked={selected.has(l.id)} onChange={() => toggleOne(l.id)} aria-label={`Selecionar ${l.arenaName}`} className="accent-orange-500" />
                            </td>
                            <td className="px-5 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100">
                              {l.arenaName}
                              {l.avaliacao != null && (
                                <span className="ml-2 inline-flex items-center gap-0.5 text-xs font-normal text-gray-500 dark:text-gray-400">
                                  <Star size={11} className="text-amber-400 fill-amber-400" />{l.avaliacao.toFixed(1)} ({l.numAvaliacoes ?? 0})
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-4 text-sm text-gray-600 dark:text-gray-400 max-w-[240px] truncate" title={l.address ?? ''}>
                              {l.address ?? ([l.city, l.state].filter(Boolean).join(' - ') || '—')}
                            </td>
                            <td className="px-5 py-4 text-sm text-gray-600 dark:text-gray-400 whitespace-nowrap">{l.whatsapp ?? '—'}</td>
                            <td className="px-5 py-4 text-sm">
                              <span className={cn('inline-block text-xs font-semibold rounded-full px-2.5 py-1', SITE_COLOR[l.statusSite])}>{SITE_LABEL[l.statusSite]}</span>
                              {l.destinoReal && (
                                <a href={l.destinoReal} target="_blank" rel="noreferrer" className="ml-1.5 align-middle text-gray-300 hover:text-orange-500" title={l.destinoReal}>
                                  <Globe size={12} className="inline" />
                                </a>
                              )}
                            </td>
                            <td className="px-5 py-4 text-sm max-w-[200px] truncate">
                              {l.instagram ? (
                                <a href={/^https?:\/\//i.test(l.instagram) ? l.instagram : `https://${l.instagram}`} target="_blank" rel="noreferrer" className="text-orange-600 hover:underline dark:text-orange-400" title={l.instagram}>
                                  {instagramLabel(l.instagram)}
                                </a>
                              ) : (
                                <span className="text-gray-300 dark:text-gray-600">—</span>
                              )}
                            </td>
                            <td className="px-5 py-4 text-sm">
                              <select
                                value={l.status}
                                disabled={updatingId === l.id}
                                onChange={(e) => handleContatoChange(l, e.target.value as StatusContato)}
                                aria-label={`Status de contato de ${l.arenaName}`}
                                className={cn('text-xs font-semibold rounded-full px-2.5 py-1 border-0 outline-none cursor-pointer', CONTATO_COLOR[l.status])}
                              >
                                {CONTATO_OPTIONS.map((s) => <option key={s} value={s}>{CONTATO_LABEL[s]}</option>)}
                              </select>
                            </td>
                            <td className="px-5 py-4 text-sm">
                              <select
                                value={l.responsavel ?? ''}
                                disabled={updatingId === l.id}
                                onChange={(e) => handleLeadUpdate(l, { responsavel: (e.target.value || null) as Responsavel | null })}
                                aria-label={`Responsável por ${l.arenaName}`}
                                className="text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 px-2 py-1 outline-none cursor-pointer"
                              >
                                <option value="">Ninguém</option>
                                {RESPONSAVEL_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                              </select>
                            </td>
                            <td className="px-5 py-4 text-sm min-w-[180px] max-w-[260px]">
                              {editingNotes?.id === l.id ? (
                                <textarea
                                  autoFocus
                                  rows={3}
                                  maxLength={2000}
                                  value={editingNotes.text}
                                  onChange={(e) => setEditingNotes({ id: l.id, text: e.target.value })}
                                  onBlur={() => saveNotes(l, editingNotes.text)}
                                  onKeyDown={(e) => { if (e.key === 'Escape') setEditingNotes(null) }}
                                  aria-label={`Notas de ${l.arenaName}`}
                                  className="w-full text-xs rounded-lg border border-orange-300 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 px-2 py-1.5 outline-none focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30"
                                />
                              ) : (
                                <button
                                  onClick={() => setEditingNotes({ id: l.id, text: l.notes ?? '' })}
                                  title={l.notes ?? 'Adicionar nota'}
                                  className={cn('text-left text-xs w-full truncate', l.notes ? 'text-gray-600 dark:text-gray-400' : 'text-gray-300 dark:text-gray-600 hover:text-orange-500')}
                                >
                                  {l.notes ?? <span className="inline-flex items-center gap-1"><StickyNote size={12} /> Adicionar nota</span>}
                                </button>
                              )}
                            </td>
                            <td className="px-5 py-4 text-right">
                              {wa ? (
                                <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg bg-green-500 hover:bg-green-600 text-white px-3 py-1.5 whitespace-nowrap">
                                  <MessageCircle size={13} /> Chamar no WhatsApp
                                </a>
                              ) : (
                                <span className="text-xs text-gray-300 dark:text-gray-600">Sem telefone</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={!!deletingNicho}
        title="Apagar aba"
        message={deletingNicho ? `Apagar a aba "${deletingNicho.nome}" e todos os leads dela?` : ''}
        confirmLabel="Apagar"
        onConfirm={confirmDeleteNicho}
        onClose={() => setDeletingNicho(null)}
      />

      <ConfirmDialog
        open={!!repetidas}
        title="Busca repetida"
        message={repetidas && active
          ? `Você já buscou "${active.nome}" em ${repetidas.map((r) => `"${r.cidade}" ${diasLabel(r.diasAtras)}`).join(', ')}. Buscar de novo mesmo assim?`
          : ''}
        confirmLabel="Buscar de novo"
        onConfirm={executarBusca}
        onClose={() => setRepetidas(null)}
      />

      <ImportPreviewModal
        open={!!preview}
        rows={preview?.rows ?? []}
        totalRows={preview?.totalRows ?? 0}
        truncated={preview?.truncated ?? false}
        onClose={() => setPreview(null)}
        onConfirm={handleConfirmImport}
        confirming={confirmingImport}
      />
    </SuperAdminLayout>
  )
}
