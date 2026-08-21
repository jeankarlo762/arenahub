import { useEffect, useState, useCallback } from 'react'
import toast from 'react-hot-toast'
import { ScrollText, Search, ChevronLeft, ChevronRight, Shield, User as UserIcon, KeyRound } from 'lucide-react'
import * as superAdminApi from '../../api/superadmin.api'
import type { GlobalAuditLog } from '../../api/superadmin.api'
import type { Tenant } from '../../types/tenant'
import { Spinner } from '../../components/ui/Spinner'
import { SuperAdminLayout } from './SuperAdminLayout'

const ENTITY_LABELS: Record<string, string> = {
  Court: 'Quadra', Schedule: 'Horário', Booking: 'Agendamento', Payment: 'Pagamento',
  Tournament: 'Torneio', TournamentTeam: 'Time de torneio', BarProduct: 'Produto do bar',
  BarOrder: 'Comanda', BarOrderItem: 'Item de comanda', BarCategory: 'Categoria do bar',
  BarTransaction: 'Transação do bar', Client: 'Cliente', Rental: 'Mensalista',
  RentalPayment: 'Mensalidade', Player: 'Jogador', User: 'Usuário',
  Tenant: 'Arena', PaymentFee: 'Taxa de pagamento', Auth: 'Autenticação',
}

const ACTION_LABELS: Record<string, string> = {
  CREATE: 'Criação', UPDATE: 'Edição', DELETE: 'Exclusão',
  UPDATE_MANY: 'Edição em lote', DELETE_MANY: 'Exclusão em lote', UPSERT: 'Atualização',
  MASTER_KEY_LOGIN: 'Acesso master key',
}

const ACTION_STYLES: Record<string, string> = {
  CREATE: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
  UPDATE: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
  UPSERT: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
  UPDATE_MANY: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
  DELETE: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
  DELETE_MANY: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
  MASTER_KEY_LOGIN: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',
}

const ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'UPDATE_MANY', 'DELETE_MANY', 'UPSERT', 'MASTER_KEY_LOGIN']

const entityLabel = (e: string) => ENTITY_LABELS[e] ?? e
const actionLabel = (a: string) => ACTION_LABELS[a] ?? a

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export default function SuperAdminAuditoria() {
  const [logs, setLogs] = useState<GlobalAuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const pageSize = 50

  const [tenants, setTenants] = useState<Tenant[]>([])
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [tenantId, setTenantId] = useState('')
  const [action, setAction] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await superAdminApi.listGlobalAudit({
        page, pageSize,
        ...(tenantId ? { tenantId } : {}),
        ...(action ? { action } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      })
      setLogs(res.logs)
      setTotal(res.total)
      setTotalPages(res.totalPages)
    } catch {
      toast.error('Erro ao carregar auditoria')
    } finally {
      setLoading(false)
    }
  }, [page, tenantId, action, search, startDate, endDate])

  useEffect(() => { load() }, [load])
  useEffect(() => { superAdminApi.listTenants().then(setTenants).catch(() => {}) }, [])
  useEffect(() => { setPage(1) }, [tenantId, action, search, startDate, endDate])
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 350)
    return () => clearTimeout(t)
  }, [searchInput])

  return (
    <SuperAdminLayout title="Auditoria" subtitle="Registro de todas as ações em todas as arenas">
      {/* Filters */}
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 mb-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative md:col-span-2 lg:col-span-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Responsável ou descrição..."
            className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
          />
        </div>
        <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className="text-sm rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none">
          <option value="">Todas as arenas</option>
          {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select value={action} onChange={(e) => setAction(e.target.value)} className="text-sm rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none">
          <option value="">Toda ação</option>
          {ACTIONS.map((a) => <option key={a} value={a}>{actionLabel(a)}</option>)}
        </select>
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="text-sm rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" />
        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="text-sm rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" />
      </div>

      <p className="text-xs text-gray-400 dark:text-gray-500 mb-2">{total} registro(s)</p>

      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 gap-3">
            <Spinner size="md" />
            <span className="text-sm text-gray-400 dark:text-gray-500">Carregando auditoria...</span>
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400 dark:text-gray-500">
            <ScrollText size={40} className="opacity-30" />
            <p className="text-sm">Nenhum registro encontrado</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800">
                  {['Data / Hora', 'Arena', 'Responsável', 'Ação', 'Onde', 'O que foi feito'].map((h) => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-b border-gray-50 dark:border-gray-800 last:border-0 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors align-top">
                    <td className="px-5 py-3 text-sm text-gray-600 dark:text-gray-400 whitespace-nowrap">{fmtDateTime(log.createdAt)}</td>
                    <td className="px-5 py-3">
                      <span className="inline-block px-2.5 py-1 rounded-full text-xs font-medium bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300">{log.tenantName}</span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center shrink-0">
                          {log.action === 'MASTER_KEY_LOGIN'
                            ? <KeyRound size={13} className="text-amber-600 dark:text-amber-400" />
                            : log.userRole === 'ADMIN' || log.userRole === 'SUPERADMIN'
                              ? <Shield size={13} className="text-blue-600 dark:text-blue-400" />
                              : <UserIcon size={13} className="text-gray-500 dark:text-gray-400" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{log.userName ?? 'Sistema'}</p>
                          {log.userEmail && <p className="text-xs text-gray-400 dark:text-gray-500 truncate">{log.userEmail}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${ACTION_STYLES[log.action] ?? 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'}`}>
                        {actionLabel(log.action)}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-sm text-gray-700 dark:text-gray-300">{entityLabel(log.entity)}</td>
                    <td className="px-5 py-3 text-sm text-gray-600 dark:text-gray-400">{log.summary ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-xs text-gray-400 dark:text-gray-500">Página {page} de {totalPages}</p>
          <div className="flex items-center gap-2">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed">
              <ChevronLeft size={14} /> Anterior
            </button>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed">
              Próxima <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
