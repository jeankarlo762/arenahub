import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Search, Target, Phone, Instagram as InstagramIcon, Trash2, MapPin, Globe, Upload, AlertTriangle } from 'lucide-react'
import { SuperAdminLayout } from './SuperAdminLayout'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { cn } from '../../utils/cn'
import { errMsg } from '../../utils/apiError'
import * as prospectApi from '../../api/prospect.api'
import type { Prospect, ProspectStatus, ImportProspectRow } from '../../api/prospect.api'

const STATUS_LABEL: Record<ProspectStatus, string> = {
  PROSPECT: 'Prospect', CONTACTED: 'Contatado', NOT_INTERESTED: 'Sem interesse', CONVERTED: 'Convertido',
}
const STATUS_COLOR: Record<ProspectStatus, string> = {
  PROSPECT: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
  CONTACTED: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  NOT_INTERESTED: 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400',
  CONVERTED: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
}
const STATUS_OPTIONS: ProspectStatus[] = ['PROSPECT', 'CONTACTED', 'NOT_INTERESTED', 'CONVERTED']

function whatsappLink(raw: string): string {
  const digits = raw.split('/')[0].replace(/\D/g, '')
  return `https://wa.me/${digits.startsWith('55') ? digits : `55${digits}`}`
}

type PreviewRow = ImportProspectRow & { include: boolean }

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
      if (!next.arenaName.trim()) warnings.push('Nome da arena não encontrado')
      if (!next.whatsapp.trim()) warnings.push('WhatsApp não encontrado')
      return { ...next, warnings }
    }))
  }

  const includedCount = edited.filter((r) => r.include).length

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Importar planilha de prospecção"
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
                {['', 'Arena', 'WhatsApp', 'Cidade/UF', 'Contato', ''].map((h) => (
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
  const [prospects, setProspects] = useState<Prospect[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProspectStatus | ''>('')
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Prospect | null>(null)

  const [importing, setImporting] = useState(false)
  const [confirmingImport, setConfirmingImport] = useState(false)
  const [preview, setPreview] = useState<{ rows: PreviewRow[]; totalRows: number; truncated: boolean } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function load() {
    setLoading(true)
    try {
      setProspects(await prospectApi.listProspects())
    } catch {
      toast.error('Erro ao carregar a base de prospecção')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return prospects.filter((p) => {
      if (statusFilter && p.status !== statusFilter) return false
      if (!q) return true
      return p.arenaName.toLowerCase().includes(q) || (p.city ?? '').toLowerCase().includes(q) || p.whatsapp.includes(q)
    })
  }, [prospects, search, statusFilter])

  async function handleStatusChange(prospect: Prospect, status: ProspectStatus) {
    setUpdatingId(prospect.id)
    try {
      const updated = await prospectApi.updateProspectStatus(prospect.id, status)
      setProspects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar status')
    } finally {
      setUpdatingId(null)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    try {
      await prospectApi.deleteProspect(deleting.id)
      setProspects((prev) => prev.filter((p) => p.id !== deleting.id))
      toast.success('Contato removido')
      setDeleting(null)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover')
    }
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: prospects.length }
    for (const p of prospects) c[p.status] = (c[p.status] ?? 0) + 1
    return c
  }, [prospects])

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImporting(true)
    try {
      const result = await prospectApi.importProspectsPreview(file)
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
    const toImport = rows.filter((r) => r.include && r.arenaName.trim() && r.whatsapp.trim())
    if (toImport.length === 0) { toast.error('Nenhuma linha válida marcada'); return }
    setConfirmingImport(true)
    try {
      const result = await prospectApi.importProspects(toImport)
      toast.success(`${result.created} contato(s) importado(s)${result.skipped > 0 ? ` (${result.skipped} duplicado(s) pulado(s))` : ''}`)
      setPreview(null)
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao importar')
    } finally {
      setConfirmingImport(false)
    }
  }

  return (
    <SuperAdminLayout
      title="Prospecção"
      subtitle="Base de contatos pra prospecção comercial — ainda não são leads do Pipeline"
      action={
        <>
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFileChange} />
          <Button variant="secondary" onClick={() => fileInputRef.current?.click()} loading={importing}>
            <Upload size={15} /> Importar planilha
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setStatusFilter('')}
            className={cn('text-xs font-medium px-3 py-1.5 rounded-full border transition-colors',
              statusFilter === '' ? 'bg-orange-500 border-orange-500 text-white' : 'border-gray-200 dark:border-gray-700 text-gray-500 hover:border-orange-300')}
          >
            Todos ({counts.ALL ?? 0})
          </button>
          {STATUS_OPTIONS.map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn('text-xs font-medium px-3 py-1.5 rounded-full border transition-colors',
                statusFilter === s ? 'bg-orange-500 border-orange-500 text-white' : 'border-gray-200 dark:border-gray-700 text-gray-500 hover:border-orange-300')}
            >
              {STATUS_LABEL[s]} ({counts[s] ?? 0})
            </button>
          ))}
        </div>

        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por arena, cidade ou WhatsApp..."
            className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:border-orange-400 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30 outline-none"
          />
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16 gap-3">
              <Spinner size="md" />
              <span className="text-sm text-gray-400 dark:text-gray-500">Carregando prospecção...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400 dark:text-gray-500">
              <Target size={40} className="opacity-30" />
              <p className="text-sm">{search || statusFilter ? 'Nenhum contato encontrado' : 'Nenhum contato na base de prospecção'}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800">
                    {['Arena', 'Local', 'WhatsApp', 'Esportes', 'Sistema atual', 'Status', ''].map((h) => (
                      <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id} className="border-b border-gray-50 dark:border-gray-800 last:border-0 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <td className="px-5 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100">
                        {p.arenaName}
                        <span className="inline-flex items-center gap-1 ml-1.5 align-middle">
                          {p.instagram && (
                            <a href={`https://instagram.com/${p.instagram.replace('@', '')}`} target="_blank" rel="noreferrer" className="text-gray-300 hover:text-orange-500" title={p.instagram}>
                              <InstagramIcon size={12} />
                            </a>
                          )}
                          {p.website && (
                            <a href={p.website.startsWith('http') ? p.website : `https://${p.website}`} target="_blank" rel="noreferrer" className="text-gray-300 hover:text-orange-500" title={p.website}>
                              <Globe size={12} />
                            </a>
                          )}
                          {p.googleMapsUrl && (
                            <a href={p.googleMapsUrl} target="_blank" rel="noreferrer" className="text-gray-300 hover:text-orange-500" title="Ver no Google Maps">
                              <MapPin size={12} />
                            </a>
                          )}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-600 dark:text-gray-400" title={p.address ?? ''}>{[p.city, p.state].filter(Boolean).join(' - ') || '—'}</td>
                      <td className="px-5 py-4 text-sm text-gray-600 dark:text-gray-400">
                        <a href={whatsappLink(p.whatsapp)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-orange-600">
                          <Phone size={12} className="text-gray-400" />{p.whatsapp}
                        </a>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-500 dark:text-gray-400 max-w-[220px] truncate" title={p.sports ?? ''}>{p.sports ?? '—'}</td>
                      <td className="px-5 py-4 text-sm text-gray-500 dark:text-gray-400">{p.currentSystem ?? '—'}</td>
                      <td className="px-5 py-4 text-sm">
                        <select
                          value={p.status}
                          disabled={updatingId === p.id}
                          onChange={(e) => handleStatusChange(p, e.target.value as ProspectStatus)}
                          className={cn('text-xs font-semibold rounded-full px-2.5 py-1 border-0 outline-none cursor-pointer', STATUS_COLOR[p.status])}
                        >
                          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                        </select>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button onClick={() => setDeleting(p)} className="p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors" title="Remover contato">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!deleting}
        title="Remover contato"
        message={deleting ? `Remover "${deleting.arenaName}" da base de prospecção?` : ''}
        confirmLabel="Remover"
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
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
