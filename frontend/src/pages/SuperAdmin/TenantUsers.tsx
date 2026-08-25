import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { UserRound, Plus, Shield, User as UserIcon, Search, Pencil, Trash2, Building2, Eye, EyeOff, Clock } from 'lucide-react'
import * as superAdminApi from '../../api/superadmin.api'
import type { Tenant, GlobalUser } from '../../types/tenant'
import { Spinner } from '../../components/ui/Spinner'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { errMsg } from '../../utils/apiError'
import { formatExpiryLabel } from '../../utils/format'
import { SuperAdminLayout } from './SuperAdminLayout'

const createSchema = z.object({
  tenantId: z.string().min(1, 'Selecione a arena'),
  name: z.string().min(1, 'Nome obrigatório'),
  email: z.string().email('Email inválido'),
  password: z.string().min(6, 'Mínimo 6 caracteres'),
  role: z.enum(['ADMIN', 'OPERATOR']),
})
type CreateForm = z.infer<typeof createSchema>

const editSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  role: z.enum(['ADMIN', 'OPERATOR']),
  password: z.string().optional().refine((v) => !v || v.length >= 6, 'Mínimo 6 caracteres'),
})
type EditForm = z.infer<typeof editSchema>

export default function TenantUsersPage() {
  const [searchParams] = useSearchParams()
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [users, setUsers] = useState<GlobalUser[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState(() => searchParams.get('tenant') ?? '')
  const [openCreate, setOpenCreate] = useState(false)
  const [editUser, setEditUser] = useState<GlobalUser | null>(null)
  const [actionId, setActionId] = useState<string | null>(null)
  const [showCreatePassword, setShowCreatePassword] = useState(false)
  const [showEditPassword, setShowEditPassword] = useState(false)
  const [toggleConfirmUser, setToggleConfirmUser] = useState<GlobalUser | null>(null)
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<GlobalUser | null>(null)

  const createForm = useForm<CreateForm>({ resolver: zodResolver(createSchema), defaultValues: { role: 'OPERATOR' } })
  const editForm = useForm<EditForm>({ resolver: zodResolver(editSchema) })

  async function load() {
    setLoading(true)
    try {
      const [u, t] = await Promise.all([superAdminApi.listAllUsers(), superAdminApi.listTenants()])
      setUsers(u)
      setTenants(t)
    } catch {
      toast.error('Erro ao carregar usuários')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  // Keep the search field in sync with ?tenant= when navigating here (e.g. from
  // the "Gerenciar usuários" link on a tenant) even if the page was already mounted.
  useEffect(() => {
    const tenantParam = searchParams.get('tenant')
    if (tenantParam) setSearch(tenantParam)
  }, [searchParams])

  // Show ALL users by default; filter by tenant name (or user name/email) on
  // search. Always grouped/ordered by tenant first (orphans without arena last).
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = !q ? users : users.filter((u) =>
      u.tenantName.toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q),
    )
    return [...base].sort((a, b) => {
      const an = a.tenantId ? a.tenantName : '￿'
      const bn = b.tenantId ? b.tenantName : '￿'
      return an.localeCompare(bn, 'pt') || a.name.localeCompare(b.name, 'pt')
    })
  }, [users, search])

  async function onCreate(data: CreateForm) {
    try {
      await superAdminApi.createTenantUser(data.tenantId, {
        name: data.name, email: data.email, password: data.password, role: data.role,
      })
      toast.success('Usuário criado — login já está ativo')
      setOpenCreate(false)
      createForm.reset({ role: 'OPERATOR' })
      load()
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Erro ao criar usuário')
    }
  }

  function openEdit(user: GlobalUser) {
    setEditUser(user)
    editForm.reset({ name: user.name, role: user.role, password: '' })
  }

  async function onEdit(data: EditForm) {
    if (!editUser) return
    try {
      await superAdminApi.updateUser(editUser.id, {
        name: data.name, role: data.role, ...(data.password ? { password: data.password } : {}),
      })
      toast.success('Usuário atualizado')
      setEditUser(null)
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar usuário')
    }
  }

  async function handleToggle(user: GlobalUser) {
    setActionId(user.id)
    try {
      await superAdminApi.updateUser(user.id, { active: !user.active })
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao alterar status')
    } finally {
      setActionId(null)
    }
  }

  async function handleConfirmToggle() {
    if (!toggleConfirmUser) return
    const user = toggleConfirmUser
    setToggleConfirmUser(null)
    await handleToggle(user)
  }

  // Hard delete — o backend recusa quando o usuário é o único admin da arena.
  async function handleConfirmDelete() {
    if (!deleteConfirmUser) return
    const user = deleteConfirmUser
    setActionId(user.id)
    try {
      await superAdminApi.deleteUser(user.id)
      toast.success(`${user.name} excluído${user.tenantId ? ` de ${user.tenantName}` : ''}`)
      setDeleteConfirmUser(null)
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir usuário')
    } finally {
      setActionId(null)
    }
  }

  return (
    <SuperAdminLayout
      title="Usuários dos Tenants"
      subtitle="Todos os usuários de todas as arenas"
      action={<Button onClick={() => setOpenCreate(true)} disabled={tenants.length === 0}><Plus size={16} />Novo Usuário</Button>}
    >
      {/* Search */}
      <div className="relative mb-4">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar pelo nome do tenant (ou usuário/email)..."
          className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:border-orange-400 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30 outline-none"
        />
      </div>

      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 gap-3">
            <Spinner size="md" />
            <span className="text-sm text-gray-400 dark:text-gray-500">Carregando usuários...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400 dark:text-gray-500">
            <UserRound size={40} className="opacity-30" />
            <p className="text-sm">{search ? 'Nenhum usuário encontrado' : 'Nenhum usuário cadastrado ainda'}</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800">
                {['Arena', 'Usuário', 'Email', 'Função', 'Status', 'Ações'].map((h) => (
                  <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((user) => (
                <tr key={user.id} className="border-b border-gray-50 dark:border-gray-800 last:border-0 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                  <td className="px-5 py-4">
                    {user.tenantId ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300" title={`Arena do usuário: ${user.tenantName}`}>
                        <Building2 size={11} />{user.tenantName}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400" title="Usuário sem arena vinculada">
                        <Building2 size={11} />Sem arena
                      </span>
                    )}
                    {user.tenantActive === false && (
                      <span className="block mt-1 text-[11px] font-medium text-red-500 dark:text-red-400">Arena inativa</span>
                    )}
                    {user.tenantTrialExpiresAt && (
                      <span className="flex items-center gap-1 mt-1 text-[11px] font-medium text-orange-600 dark:text-orange-400" title="Login temporário da arena">
                        <Clock size={10} />
                        {formatExpiryLabel(user.tenantTrialExpiresAt)}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center">
                        <UserIcon size={14} className="text-gray-500 dark:text-gray-400" />
                      </div>
                      <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{user.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-sm text-gray-600 dark:text-gray-400">{user.email}</td>
                  <td className="px-5 py-4">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${user.role === 'ADMIN' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'}`}>
                      {user.role === 'ADMIN' ? <Shield size={11} /> : <UserIcon size={11} />}
                      {user.role === 'ADMIN' ? 'Admin' : 'Operador'}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${user.active ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${user.active ? 'bg-green-500' : 'bg-red-400'}`} />
                      {user.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEdit(user)}
                        className="text-xs font-medium px-3 py-1.5 rounded-lg text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors inline-flex items-center gap-1"
                      >
                        <Pencil size={12} />Editar
                      </button>
                      <button
                        onClick={() => (user.active ? setToggleConfirmUser(user) : handleToggle(user))}
                        disabled={actionId === user.id}
                        className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50 ${
                          user.active ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30' : 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30'
                        }`}
                      >
                        {actionId === user.id ? <Spinner size="sm" /> : user.active ? 'Desativar' : 'Ativar'}
                      </button>
                      <button
                        onClick={() => setDeleteConfirmUser(user)}
                        disabled={actionId === user.id}
                        title="Excluir usuário permanentemente"
                        className="text-xs font-medium px-3 py-1.5 rounded-lg text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        <Trash2 size={12} />Excluir
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Create user modal */}
      <Modal
        open={openCreate}
        onClose={() => { setOpenCreate(false); createForm.reset({ role: 'OPERATOR' }) }}
        title="Novo Usuário"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setOpenCreate(false); createForm.reset({ role: 'OPERATOR' }) }}>Cancelar</Button>
            <Button onClick={createForm.handleSubmit(onCreate)} loading={createForm.formState.isSubmitting}>Criar Usuário</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Arena</label>
            <select {...createForm.register('tenantId')} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100">
              <option value="">Selecione...</option>
              {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            {createForm.formState.errors.tenantId && <p className="text-xs text-red-500">{createForm.formState.errors.tenantId.message}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Nome</label>
            <input {...createForm.register('name')} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="Maria Silva" />
            {createForm.formState.errors.name && <p className="text-xs text-red-500">{createForm.formState.errors.name.message}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Email de Login</label>
            <input {...createForm.register('email')} type="email" className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="usuario@arena.com" />
            {createForm.formState.errors.email && <p className="text-xs text-red-500">{createForm.formState.errors.email.message}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Senha de Login</label>
            <div className="relative">
              <input {...createForm.register('password')} type={showCreatePassword ? 'text' : 'password'} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 pl-3 pr-10 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="••••••" />
              <button type="button" tabIndex={-1} onClick={() => setShowCreatePassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
                {showCreatePassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {createForm.formState.errors.password && <p className="text-xs text-red-500">{createForm.formState.errors.password.message}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Função</label>
            <select {...createForm.register('role')} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100">
              <option value="OPERATOR">Operador</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
        </div>
      </Modal>

      {/* Edit user modal */}
      <Modal
        open={!!editUser}
        onClose={() => setEditUser(null)}
        title={`Editar — ${editUser?.name ?? ''}`}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditUser(null)}>Cancelar</Button>
            <Button onClick={editForm.handleSubmit(onEdit)} loading={editForm.formState.isSubmitting}>Salvar</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-xs text-gray-400 dark:text-gray-500">Arena: <span className="font-medium text-gray-600 dark:text-gray-400">{editUser?.tenantName}</span> · {editUser?.email}</p>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Nome</label>
            <input {...editForm.register('name')} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" />
            {editForm.formState.errors.name && <p className="text-xs text-red-500">{editForm.formState.errors.name.message}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Função</label>
            <select {...editForm.register('role')} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100">
              <option value="OPERATOR">Operador</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Nova Senha (opcional)</label>
            <div className="relative">
              <input {...editForm.register('password')} type={showEditPassword ? 'text' : 'password'} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 pl-3 pr-10 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="Deixe em branco para manter" />
              <button type="button" tabIndex={-1} onClick={() => setShowEditPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
                {showEditPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {editForm.formState.errors.password && <p className="text-xs text-red-500">{editForm.formState.errors.password.message}</p>}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toggleConfirmUser}
        onClose={() => setToggleConfirmUser(null)}
        onConfirm={handleConfirmToggle}
        title="Desativar usuário"
        message={`Desativar o acesso de "${toggleConfirmUser?.name}"? ${toggleConfirmUser?.role === 'ADMIN' ? 'Este usuário é administrador da arena. ' : ''}Ele perde o login imediatamente.`}
        confirmLabel="Desativar"
        loading={actionId === toggleConfirmUser?.id}
      />

      <ConfirmDialog
        open={!!deleteConfirmUser}
        onClose={() => setDeleteConfirmUser(null)}
        onConfirm={handleConfirmDelete}
        title="Excluir usuário"
        message={`Excluir permanentemente "${deleteConfirmUser?.name}" (${deleteConfirmUser?.email})${deleteConfirmUser?.tenantId ? ` da arena ${deleteConfirmUser.tenantName}` : ''}? Esta ação não pode ser desfeita — para apenas bloquear o acesso, use "Desativar".`}
        confirmLabel="Excluir"
        loading={actionId === deleteConfirmUser?.id}
      />
    </SuperAdminLayout>
  )
}
