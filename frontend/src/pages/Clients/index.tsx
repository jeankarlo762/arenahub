import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Search, Users, ArrowUp, ArrowDown, RotateCcw, Download } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Layout } from '../../components/layout/Layout'
import { PageHead } from '../../components/layout/PageHead'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { formatCurrency, formatPhone, displayPhone, formatPersonName } from '../../utils/format'
import { LG_MEDIA_QUERY } from '../../utils/breakpoints'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import type { Client } from '../../types/client'
import * as clientsApi from '../../api/clients.api'
import type { Rental } from '../../types/rental'
import * as rentalsApi from '../../api/rentals.api'
import { downloadCsv } from '../../utils/csv'
import { ClientDetailModal } from './ClientDetailModal'
import { ClientProfile } from './ClientProfile'

type ClientFilter = 'all' | 'frequent' | 'rental' | 'inactive'
const CLIENT_FILTERS: { value: ClientFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'frequent', label: 'Frequentes' },
  { value: 'rental', label: 'Mensalistas' },
  { value: 'inactive', label: 'Inativos' },
]

function digitsOnly(v?: string | null): string { return (v ?? '').replace(/\D/g, '') }

function isRentalClient(c: Client, rentals: Rental[]): boolean {
  const name = `${c.firstName} ${c.lastName}`.trim().toLowerCase()
  const phone = digitsOnly(c.phone)
  return rentals.some((r) =>
    r.clientId === c.id ||
    (phone.length >= 8 && digitsOnly(r.clientPhone).endsWith(phone.slice(-8))) ||
    r.clientName.trim().toLowerCase() === name,
  )
}

function useIsDesktop(): boolean {
  const query = LG_MEDIA_QUERY
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setMatches(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return matches
}

type SortField = 'nome' | 'totalSpent' | 'totalBookings' | 'totalOrders'
const SORT_OPTIONS: { value: SortField; label: string }[] = [
  { value: 'nome', label: 'Nome' },
  { value: 'totalSpent', label: 'Total gasto' },
  { value: 'totalOrders', label: 'Comandas' },
  { value: 'totalBookings', label: 'Agendamentos' },
]
const DEFAULT_SORT_FIELD: SortField = 'nome'
const DEFAULT_SORT_DIR: 'asc' | 'desc' = 'asc'

const AVATAR_COLORS = [
  'bg-primary-soft text-primary-soft-fg',
  'bg-tone-sky-bg text-tone-sky-fg',
  'bg-tone-green-bg text-tone-green-fg',
  'bg-tone-indigo-bg text-tone-indigo-fg',
  'bg-tone-red-bg text-tone-red-fg',
  'bg-tone-amber-bg text-tone-amber-fg',
  'bg-tone-gray-bg text-tone-gray-fg',
]

function avatarColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) & 0xffff
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

const schema = z.object({
  firstName: z.string().min(1, 'Nome obrigatório'),
  lastName: z.string(), // opcional
  phone: z.string().optional(),
})
type FormData = z.infer<typeof schema>

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [searchParams] = useSearchParams()
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '')
  const [formOpen, setFormOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [selected, setSelected] = useState<Client | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [detailClient, setDetailClient] = useState<Client | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [sortField, setSortField] = useState<SortField>(DEFAULT_SORT_FIELD)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(DEFAULT_SORT_DIR)
  const [clientFilter, setClientFilter] = useState<ClientFilter>('all')
  const [profileId, setProfileId] = useState<string | null>(null)
  const [rentals, setRentals] = useState<Rental[]>([])
  const isDesktop = useIsDesktop()
  const filtersActive = sortField !== DEFAULT_SORT_FIELD || sortDir !== DEFAULT_SORT_DIR

  const { register, handleSubmit, reset, setValue, formState: { errors, isSubmitting } } = useForm<FormData>({ resolver: zodResolver(schema) })

  // Busca global do Header navega para /clients?q=… (inclusive já estando nesta tela).
  const urlQuery = searchParams.get('q')
  useEffect(() => { if (urlQuery !== null) setSearch(urlQuery) }, [urlQuery])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => setDebouncedSearch(search), 300)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [search])

  const load = useCallback(async () => {
    setLoading(true)
    try { setClients(await clientsApi.listClients(debouncedSearch || undefined)) }
    finally { setLoading(false) }
  }, [debouncedSearch])

  useEffect(() => { load() }, [load])
  useEffect(() => { rentalsApi.listRentals({ active: true }).then(setRentals).catch(() => {}) }, [])

  function openCreate() { setSelected(null); reset({ firstName: '', lastName: '', phone: '' }); setFormOpen(true) }
  function openEdit(c: Client) { setSelected(c); reset({ firstName: c.firstName, lastName: c.lastName, phone: c.phone ?? '' }); setFormOpen(true) }
  function openDetail(c: Client) { setDetailClient(c); setDetailOpen(true) }

  function clearFilters() {
    setSortField(DEFAULT_SORT_FIELD)
    setSortDir(DEFAULT_SORT_DIR)
  }

  const sortedClients = useMemo(() => {
    const list = [...clients]
    list.sort((a, b) => {
      let cmp: number
      if (sortField === 'nome') {
        cmp = `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'pt-BR')
      } else {
        cmp = (a[sortField] ?? 0) - (b[sortField] ?? 0)
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
    return list
  }, [clients, sortField, sortDir])

  async function onSubmit(data: FormData) {
    try {
      if (selected) {
        await clientsApi.updateClient(selected.id, data)
        toast.success('Cliente atualizado')
      } else {
        await clientsApi.createClient(data)
        toast.success('Cliente cadastrado')
      }
      setFormOpen(false)
      load()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message
      toast.error(msg ?? 'Erro ao salvar cliente')
    }
  }

  async function handleDelete() {
    if (!selected) return
    setDeleting(true)
    try {
      await clientsApi.deleteClient(selected.id)
      toast.success('Cliente removido')
      if (profileId === selected.id) setProfileId(null)
      setDeleteOpen(false)
      load()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message
      toast.error(msg ?? 'Erro ao remover cliente')
    }
    finally { setDeleting(false) }
  }

  const visibleClients = useMemo(() => sortedClients.filter((c) => {
    if (clientFilter === 'frequent') return (c.totalBookings ?? 0) >= 5
    if (clientFilter === 'rental') return isRentalClient(c, rentals)
    if (clientFilter === 'inactive') return (c.totalBookings ?? 0) === 0 && (c.totalOrders ?? 0) === 0
    return true
  }), [sortedClients, clientFilter, rentals])

  const profileClient = profileId ? clients.find((c) => c.id === profileId) ?? null : null

  function selectClient(c: Client) {
    if (isDesktop) setProfileId(c.id)
    else openDetail(c)
  }

  function exportCsv() {
    downloadCsv(
      [
        ['Nome', 'Sobrenome', 'Telefone', 'Agendamentos', 'Comandas', 'Total gasto'],
        ...visibleClients.map((c) => [c.firstName, c.lastName, displayPhone(c.phone), c.totalBookings ?? 0, c.totalOrders ?? 0, formatCurrency(c.totalSpent ?? 0)]),
      ],
      'clientes.csv',
    )
  }

  return (
    <Layout title="Clientes" hideTitle>
      <div className="flex flex-col gap-4">
        <PageHead
          title="Clientes"
          subtitle={loading ? 'Carregando…' : `${clients.length} ${clients.length === 1 ? 'cadastrado' : 'cadastrados'} · ${rentals.length} ${rentals.length === 1 ? 'mensalista' : 'mensalistas'}`}
        >
          <Button variant="secondary" onClick={exportCsv} disabled={visibleClients.length === 0}><Download size={15} /> Exportar</Button>
          <Button onClick={openCreate}>Novo cliente</Button>
        </PageHead>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-full sm:w-[340px] sm:mr-2">
            <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por nome ou telefone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 h-10 text-sm rounded-full border border-border focus:border-orange-500 focus:ring-1 focus:ring-orange-400 outline-none bg-surface text-fg placeholder:text-fg-muted"
            />
          </div>
          {CLIENT_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setClientFilter(f.value)}
              className={`px-3.5 h-8 rounded-full text-xs border transition-colors ${
                clientFilter === f.value ? 'bg-primary-500 border-primary-500 text-on-brand font-semibold' : 'bg-surface border-border text-fg-muted font-medium hover:text-fg'
              }`}
            >
              {f.label}
            </button>
          ))}
          {!loading && clients.length > 0 && (
            <div className="flex items-center gap-2 ml-auto">
              <Select
                options={SORT_OPTIONS}
                value={sortField}
                onChange={(e) => setSortField(e.target.value as SortField)}
                className="w-auto min-w-40"
              />
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                title={sortDir === 'asc' ? 'Crescente' : 'Decrescente'}
                className="p-2 rounded-lg border border-border text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors"
              >
                {sortDir === 'asc' ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
              </button>
              {filtersActive && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="flex items-center gap-1.5 text-xs font-semibold italic text-fg-muted hover:text-tone-red-fg transition-colors"
                >
                  <RotateCcw size={13} /> Limpar
                </button>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
        ) : clients.length === 0 ? (
          <EmptyState icon={<Users size={48} />} title="Nenhum cliente cadastrado" description="Adicione clientes para gerenciá-los aqui" action={{ label: 'Novo cliente', onClick: openCreate }} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
            <div className="bg-surface rounded-2xl border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr>
                      {['Cliente', 'Telefone', 'Reservas', 'Comandas', 'Total gasto'].map((h, i) => (
                        <th key={h} className={`px-4 pt-4 pb-2.5 text-[11px] font-medium text-fg-muted ${i >= 2 ? 'text-right' : 'text-left'}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border border-t border-border">
                    {visibleClients.length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-fg-muted">Nenhum cliente neste filtro</td></tr>
                    ) : visibleClients.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => selectClient(c)}
                        className={`cursor-pointer transition-colors ${profileId === c.id ? 'bg-primary-soft' : 'hover:bg-surface-hover'}`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${avatarColor(c.firstName + c.lastName)}`}>
                              <span className="text-xs font-extrabold italic">{c.firstName[0]}{c.lastName[0]}</span>
                            </div>
                            <span className="text-sm font-semibold text-fg">{c.firstName} {c.lastName}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-fg-muted whitespace-nowrap">{displayPhone(c.phone) || '—'}</td>
                        <td className="px-4 py-3 text-sm text-fg text-right">{c.totalBookings ?? 0}</td>
                        <td className="px-4 py-3 text-sm text-fg text-right">{c.totalOrders ?? 0}</td>
                        <td className="px-4 py-3 text-sm font-bold italic text-fg text-right whitespace-nowrap">{formatCurrency(c.totalSpent ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-fg-muted text-right px-4 py-2 border-t border-border">
                {visibleClients.length} cliente{visibleClients.length !== 1 ? 's' : ''}
              </p>
            </div>

            <aside className="hidden lg:block lg:sticky lg:top-24 bg-surface rounded-2xl border border-border p-5">
              {profileClient ? (
                <ClientProfile
                  key={profileClient.id}
                  client={profileClient}
                  onEdit={() => openEdit(profileClient)}
                  onDelete={() => { setSelected(profileClient); setDeleteOpen(true) }}
                />
              ) : (
                <div className="text-center py-10 text-fg-muted">
                  <Users size={36} className="mx-auto mb-2 opacity-40" />
                  <p className="text-sm">Selecione um cliente para ver o perfil</p>
                </div>
              )}
            </aside>
          </div>
        )}
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={selected ? 'Editar Cliente' : 'Novo Cliente'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>{selected ? 'Salvar' : 'Cadastrar'}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Nome *" placeholder="João" error={errors.firstName?.message} {...register('firstName', { onBlur: (e) => setValue('firstName', formatPersonName(e.target.value)) })} />
            <Input label="Sobrenome" placeholder="Silva (opcional)" error={errors.lastName?.message} {...register('lastName', { onBlur: (e) => setValue('lastName', formatPersonName(e.target.value, { surname: true })) })} />
          </div>
          <Input label="Telefone" placeholder="(11) 99999-9999" inputMode="tel"
            {...register('phone')} onChange={(e) => setValue('phone', formatPhone(e.target.value))} />
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Remover cliente"
        message={`Deseja remover "${selected?.firstName} ${selected?.lastName}"?`}
        confirmLabel="Remover"
        loading={deleting}
      />

      {detailClient && (
        <ClientDetailModal
          client={detailClient}
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
        />
      )}
    </Layout>
  )
}
