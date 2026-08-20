import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Plus, Search, Pencil, Trash2, Users, ArrowUp, ArrowDown, RotateCcw } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Layout } from '../../components/layout/Layout'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { formatCurrency, formatPhone } from '../../utils/format'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import type { Client } from '../../types/client'
import * as clientsApi from '../../api/clients.api'
import { ClientDetailModal } from './ClientDetailModal'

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
  'bg-orange-100 text-orange-700',
  'bg-sky-100 text-sky-700',
  'bg-emerald-100 text-emerald-700',
  'bg-violet-100 text-violet-700',
  'bg-rose-100 text-rose-700',
  'bg-amber-100 text-amber-700',
  'bg-teal-100 text-teal-700',
]

function avatarColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) & 0xffff
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

const schema = z.object({
  firstName: z.string().min(1, 'Nome obrigatório'),
  lastName: z.string().min(1, 'Sobrenome obrigatório'),
  phone: z.string().optional(),
})
type FormData = z.infer<typeof schema>

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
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
  const filtersActive = sortField !== DEFAULT_SORT_FIELD || sortDir !== DEFAULT_SORT_DIR

  const { register, handleSubmit, reset, setValue, formState: { errors, isSubmitting } } = useForm<FormData>({ resolver: zodResolver(schema) })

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
      setDeleteOpen(false)
      load()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message
      toast.error(msg ?? 'Erro ao remover cliente')
    }
    finally { setDeleting(false) }
  }

  return (
    <Layout title="Clientes">
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-48">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por nome ou telefone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
            />
          </div>
          <Button onClick={openCreate}><Plus size={16} /> Novo Cliente</Button>
        </div>

        {!loading && clients.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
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
              className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-orange-500 transition-colors"
            >
              {sortDir === 'asc' ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
            </button>
            {filtersActive && (
              <button
                type="button"
                onClick={clearFilters}
                className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500 hover:text-red-500 dark:hover:text-red-400 transition-colors"
              >
                <RotateCcw size={13} /> Limpar filtros
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
        ) : clients.length === 0 ? (
          <EmptyState icon={<Users size={48} />} title="Nenhum cliente cadastrado" description="Adicione clientes para gerenciá-los aqui" action={{ label: 'Novo Cliente', onClick: openCreate }} />
        ) : (
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-700 overflow-hidden">
            {sortedClients.map((c) => (
              <div key={c.id} className="flex items-center gap-4 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors group">
                {/* Clicking the row (not actions) opens detail */}
                <button
                  className="flex items-center gap-4 flex-1 min-w-0 text-left"
                  onClick={() => openDetail(c)}
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${avatarColor(c.firstName + c.lastName)}`}>
                    <span className="text-sm font-bold">{c.firstName[0]}{c.lastName[0]}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{c.firstName} {c.lastName}</p>
                    {c.phone && <p className="text-xs text-gray-400 dark:text-gray-500">{c.phone}</p>}
                  </div>
                  <div className="hidden sm:flex items-center gap-4 shrink-0 text-xs text-gray-500 dark:text-gray-400 px-2">
                    <span className="text-right w-20">
                      <span className="block font-semibold text-green-600 dark:text-green-400">{formatCurrency(c.totalSpent ?? 0)}</span>
                      <span className="block">Total gasto</span>
                    </span>
                    <span className="text-right w-16">
                      <span className="block font-semibold text-gray-900 dark:text-gray-100">{c.totalBookings ?? 0}</span>
                      <span className="block">Agendamentos</span>
                    </span>
                    <span className="text-right w-16">
                      <span className="block font-semibold text-gray-900 dark:text-gray-100">{c.totalOrders ?? 0}</span>
                      <span className="block">Comandas</span>
                    </span>
                  </div>
                </button>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={(e) => { e.stopPropagation(); openEdit(c) }}
                    className="p-1.5 rounded-lg text-gray-400 dark:text-gray-500 hover:text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setSelected(c); setDeleteOpen(true) }}
                    className="p-1.5 rounded-lg text-gray-400 dark:text-gray-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && clients.length > 0 && (
          <p className="text-xs text-gray-400 dark:text-gray-500 text-right">{clients.length} cliente{clients.length !== 1 ? 's' : ''}</p>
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
            <Input label="Nome *" placeholder="João" error={errors.firstName?.message} {...register('firstName')} />
            <Input label="Sobrenome *" placeholder="Silva" error={errors.lastName?.message} {...register('lastName')} />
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
