import { useState, useEffect, useCallback } from 'react'
import { Layout } from '../../components/layout/Layout'
import { Spinner } from '../../components/ui/Spinner'
import { ScrollText, Search, ChevronLeft, ChevronRight, Shield, User as UserIcon } from 'lucide-react'
import * as auditApi from '../../api/audit.api'
import type { AuditLog } from '../../api/audit.api'

const ENTITY_LABELS: Record<string, string> = {
  Court: 'Quadra', Schedule: 'Horário', Booking: 'Agendamento', Payment: 'Pagamento',
  Tournament: 'Torneio', TournamentTeam: 'Time de torneio', BarProduct: 'Produto do bar',
  BarOrder: 'Comanda', BarOrderItem: 'Item de comanda', BarCategory: 'Categoria do bar',
  BarTransaction: 'Transação do bar', Client: 'Cliente', Rental: 'Mensalista',
  RentalPayment: 'Mensalidade', Player: 'Jogador', User: 'Usuário',
  Tenant: 'Arena', PaymentFee: 'Taxa de pagamento',
}

const ACTION_LABELS: Record<string, string> = {
  CREATE: 'Criação', UPDATE: 'Edição', DELETE: 'Exclusão',
  UPDATE_MANY: 'Edição em lote', DELETE_MANY: 'Exclusão em lote', UPSERT: 'Atualização',
}

const ACTION_STYLES: Record<string, string> = {
  CREATE: 'bg-tone-green-bg text-tone-green-fg',
  UPDATE: 'bg-tone-sky-bg text-tone-sky-fg',
  UPSERT: 'bg-tone-sky-bg text-tone-sky-fg',
  DELETE: 'bg-tone-red-bg text-tone-red-fg',
  DELETE_MANY: 'bg-tone-red-bg text-tone-red-fg',
  UPDATE_MANY: 'bg-tone-sky-bg text-tone-sky-fg',
}

const ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'UPDATE_MANY', 'DELETE_MANY', 'UPSERT']

function entityLabel(e: string) { return ENTITY_LABELS[e] ?? e }
function actionLabel(a: string) { return ACTION_LABELS[a] ?? a }

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function dayLabel(d: Date) {
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((startOf(new Date()) - startOf(d)) / 86400000)
  const full = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })
  if (diff === 0) return `Hoje · ${full}`
  if (diff === 1) return `Ontem · ${full}`
  return full
}

function groupByDay(logs: AuditLog[]) {
  const groups: { key: string; label: string; items: AuditLog[] }[] = []
  for (const log of logs) {
    const d = new Date(log.createdAt)
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.items.push(log)
    else groups.push({ key, label: dayLabel(d), items: [log] })
  }
  return groups
}

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const pageSize = 50

  const [entities, setEntities] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [entity, setEntity] = useState('')
  const [action, setAction] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await auditApi.listAuditLogs({
        page, pageSize,
        ...(entity ? { entity } : {}),
        ...(action ? { action } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      })
      setLogs(res.logs)
      setTotal(res.total)
      setTotalPages(res.totalPages)
    } finally {
      setLoading(false)
    }
  }, [page, entity, action, search, startDate, endDate])

  useEffect(() => { load() }, [load])
  useEffect(() => { auditApi.listAuditEntities().then(setEntities).catch(() => {}) }, [])

  useEffect(() => { setPage(1) }, [entity, action, search, startDate, endDate])

  return (
    <Layout title="Auditoria" subtitle={`Tudo o que foi feito no painel, por quem e quando · ${total} registro(s)`}>
      <div className="flex flex-col gap-4">
        {/* Busca + filtro por tipo (visual Pulso) */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-full sm:w-[340px] sm:mr-2">
            <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-fg-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por usuário, ação ou número"
              className="w-full pl-10 pr-4 h-10 text-sm rounded-full border border-border bg-surface text-fg placeholder:text-fg-muted focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
            />
          </div>
          {[{ v: '', l: 'Todos' }, ...ACTIONS.map((a) => ({ v: a, l: actionLabel(a) }))].map((c) => (
            <button
              key={c.v}
              onClick={() => setAction(c.v)}
              className={`px-3.5 h-8 rounded-full text-xs border transition-colors ${
                action === c.v
                  ? 'bg-primary-500 border-primary-500 text-on-brand font-semibold'
                  : 'bg-surface border-border text-fg-muted font-medium hover:text-fg'
              }`}
            >
              {c.l}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <select value={entity} onChange={(e) => setEntity(e.target.value)} className="text-sm rounded-xl border border-border px-3 h-10 bg-surface-hover text-fg focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none">
              <option value="">Toda área</option>
              {entities.map((e) => <option key={e} value={e}>{entityLabel(e)}</option>)}
            </select>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Data início"
              className="text-sm rounded-xl border border-border px-3 h-10 bg-surface-hover text-fg focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Data fim"
              className="text-sm rounded-xl border border-border px-3 h-10 bg-surface-hover text-fg focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
            />
          </div>
          {(search || entity || action || startDate || endDate) && (
            <div className="flex justify-end ml-auto">
              <button
                onClick={() => { setSearch(''); setEntity(''); setAction(''); setStartDate(''); setEndDate('') }}
                className="text-xs text-link hover:underline transition-colors"
              >
                Limpar filtros
              </button>
            </div>
          )}
        </div>

        {/* Linha do tempo agrupada por dia */}
        <div className="bg-surface rounded-2xl border border-border overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16 gap-3">
              <Spinner size="md" />
              <span className="text-sm text-fg-muted">Carregando auditoria...</span>
            </div>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-fg-muted">
              <ScrollText size={40} className="opacity-30" />
              <p className="text-sm">Nenhum registro encontrado</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr>
                    {['Data e hora', 'Usuário', 'Ação', 'Detalhe'].map((h) => (
                      <th key={h} className="px-5 pt-4 pb-2.5 text-left text-[11px] font-medium text-fg-muted">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groupByDay(logs).flatMap((group) =>
                    group.items.map((log) => (
                      <tr key={log.id} className="border-t border-border hover:bg-surface-hover transition-colors align-top">
                        <td className="px-5 py-2.5 text-[13px] text-fg whitespace-nowrap tabular-nums">{group.label} · {fmtTime(log.createdAt)}</td>
                        <td className="px-5 py-2.5 text-[13px] text-fg whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            {log.userRole === 'ADMIN' ? <Shield size={14} className="text-link" /> : <UserIcon size={14} className="text-fg-muted" />}
                            {log.userName ?? 'Sistema'}
                          </span>
                        </td>
                        <td className="px-5 py-2.5">
                          <span className={`inline-flex px-2.5 py-[3px] rounded-full text-[11px] font-medium whitespace-nowrap ${ACTION_STYLES[log.action] ?? 'bg-surface-hover text-fg-muted'}`}>
                            {actionLabel(log.action)}
                          </span>
                        </td>
                        <td className="px-5 py-2.5 text-[13px] text-fg min-w-[240px]">
                          {entityLabel(log.entity)}{log.summary ? ` · ${log.summary}` : ''}
                          {log.entityId && <span className="block text-[11px] font-mono text-fg-muted truncate max-w-[260px]" title={log.entityId}>{log.entityId}</span>}
                        </td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-xs text-fg-muted">
              {Math.min((page - 1) * pageSize + 1, total)}–{Math.min(page * pageSize, total)} de {total} registros
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-lg border border-border text-fg-muted hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft size={14} /> Anterior
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-lg border border-border text-fg-muted hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Próxima <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}