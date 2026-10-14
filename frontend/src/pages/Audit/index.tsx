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
    <Layout title="Auditoria">
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary-soft text-primary-soft-fg flex items-center justify-center">
            <ScrollText size={20} />
          </div>
          <div>
            <p className="text-sm text-fg-muted">Registro completo de todas as ações realizadas no sistema</p>
            <p className="text-xs text-fg-muted">{total} registro(s)</p>
          </div>
        </div>

        {/* Filtro por tipo */}
        <div className="flex flex-wrap gap-2">
          {[{ v: '', l: 'Todos' }, ...ACTIONS.map((a) => ({ v: a, l: actionLabel(a) }))].map((c) => (
            <button
              key={c.v}
              onClick={() => setAction(c.v)}
              className={`px-3 py-1.5 rounded-full text-sm font-semibold italic transition-colors ${
                action === c.v
                  ? 'bg-fg text-background'
                  : 'bg-surface border border-border text-fg-muted hover:bg-surface-hover'
              }`}
            >
              {c.l}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="bg-surface rounded-xl border border-border p-4 flex flex-col gap-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative lg:col-span-1 md:col-span-2">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Responsável ou descrição..."
                className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-border bg-surface text-fg focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
              />
            </div>
            <select value={entity} onChange={(e) => setEntity(e.target.value)} className="text-sm rounded-lg border border-border px-3 py-2 bg-surface focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none">
              <option value="">Toda área</option>
              {entities.map((e) => <option key={e} value={e}>{entityLabel(e)}</option>)}
            </select>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Data início"
              className="text-sm rounded-lg border border-border px-3 py-2 bg-surface focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Data fim"
              className="text-sm rounded-lg border border-border px-3 py-2 bg-surface focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
            />
          </div>
          {(search || entity || action || startDate || endDate) && (
            <div className="flex justify-end">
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
        <div className="bg-surface rounded-xl border border-border shadow-card overflow-hidden">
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
            groupByDay(logs).map((group) => (
              <section key={group.key}>
                <h3 className="px-5 py-2 bg-surface-hover border-b border-border text-[11px] font-semibold italic uppercase tracking-[.05em] text-fg-muted">
                  {group.label}
                </h3>
                <ul>
                  {group.items.map((log) => (
                    <li key={log.id} className="flex items-start gap-3 px-5 py-3 border-b border-divider last:border-0 hover:bg-surface-hover transition-colors">
                      <span className="w-12 shrink-0 pt-1 text-xs font-semibold italic text-fg-muted tabular-nums">{fmtTime(log.createdAt)}</span>
                      <div className="w-8 h-8 rounded-full bg-surface-hover border border-border flex items-center justify-center shrink-0 text-fg-muted">
                        {log.userRole === 'ADMIN' || log.userRole === 'SUPERADMIN'
                          ? <Shield size={14} className="text-link" />
                          : <UserIcon size={14} />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-fg">
                          <span className="font-semibold">{log.userName ?? 'Sistema'}</span>
                          <span className="text-fg-muted"> · {actionLabel(log.action).toLowerCase()}</span>
                        </p>
                        <p className="text-sm text-fg-muted">
                          {entityLabel(log.entity)}
                          {log.summary ? ` · ${log.summary}` : ''}
                        </p>
                        {log.entityId && (
                          <p className="text-[11px] font-mono text-fg-muted truncate max-w-[220px]" title={log.entityId}>{log.entityId}</p>
                        )}
                        {log.userEmail && <p className="text-[11px] text-fg-muted truncate hidden sm:block">{log.userEmail}</p>}
                      </div>
                      <span className={`shrink-0 inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold italic ${ACTION_STYLES[log.action] ?? 'bg-surface-hover text-fg-muted'}`}>
                        {actionLabel(log.action)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>

        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-between">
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