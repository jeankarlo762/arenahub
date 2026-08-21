import { useEffect, useMemo, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Building2, CheckCircle, XCircle, Plus, Search, Pencil, Users, Shield, User as UserIcon, Mail, Trash2, Eye, EyeOff, Clock, Timer } from 'lucide-react'
import * as superAdminApi from '../../api/superadmin.api'
import type { Tenant, TenantUser } from '../../types/tenant'
import { Spinner } from '../../components/ui/Spinner'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { formatCurrency, formatBRLInput, parseBRLInput } from '../../utils/format'
import { errMsg } from '../../utils/apiError'
import { SuperAdminLayout } from './SuperAdminLayout'
import { ALL_MODULES, DEFAULT_MODULES_CONFIG, parseModulesConfig, type ModulesConfig } from '../../config/modules'

// ── Module picker ─────────────────────────────────────────────────────────────
interface ModulePickerProps {
  value: ModulesConfig
  onChange: (v: ModulesConfig) => void
}

function ModulePicker({ value, onChange }: ModulePickerProps) {
  function toggleAdmin(key: string, checked: boolean) {
    const newAdmin = checked
      ? [...new Set([...value.admin, key])]
      : value.admin.filter((k) => k !== key)
    // If admin loses a module, operator also loses it
    const newOperator = checked
      ? value.operator
      : value.operator.filter((k) => k !== key)
    onChange({ admin: newAdmin, operator: newOperator })
  }

  function toggleOperator(key: string, checked: boolean) {
    const newOp = checked
      ? [...new Set([...value.operator, key])]
      : value.operator.filter((k) => k !== key)
    onChange({ ...value, operator: newOp })
  }

  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-3">Módulos disponíveis</p>
      <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
        {/* Header */}
        <div className="grid grid-cols-[1fr_90px_90px] bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-4 py-2">
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">Sessão</p>
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 text-center">Admin</p>
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 text-center">Operador</p>
        </div>
        {/* Rows */}
        {ALL_MODULES.map((mod) => {
          const adminEnabled = value.admin.includes(mod.key)
          const opEnabled   = value.operator.includes(mod.key)
          return (
            <div
              key={mod.key}
              className="grid grid-cols-[1fr_90px_90px] items-center px-4 py-2.5 border-b last:border-0 border-gray-100 dark:border-gray-800 hover:bg-gray-50/60 dark:hover:bg-gray-800/60 transition-colors"
            >
              <p className="text-sm text-gray-700 dark:text-gray-300">{mod.label}</p>
              <div className="flex justify-center">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-orange-500 cursor-pointer"
                  checked={adminEnabled}
                  onChange={(e) => toggleAdmin(mod.key, e.target.checked)}
                />
              </div>
              <div className="flex justify-center">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-orange-500 cursor-pointer disabled:opacity-40"
                  checked={opEnabled}
                  disabled={!adminEnabled}
                  onChange={(e) => toggleOperator(mod.key, e.target.checked)}
                />
              </div>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-gray-400 dark:text-gray-500 mt-1.5">
        O operador só pode ter acesso a módulos também habilitados para o admin.
      </p>
    </div>
  )
}

// ── Login temporário ────────────────────────────────────────────────────────────
// Duração oferecida ao criar/estender um acesso temporário. Ao expirar, o
// agendador do backend exclui a arena por completo (dados + usuários).
const TEMP_DURATION_OPTIONS = [
  { label: '1 hora', hours: 1 },
  { label: '6 horas', hours: 6 },
  { label: '12 horas', hours: 12 },
  { label: '1 dia', hours: 24 },
  { label: '3 dias', hours: 72 },
  { label: '7 dias', hours: 168 },
  { label: '15 dias', hours: 360 },
  { label: '30 dias', hours: 720 },
]

function hoursFromNowIso(hours: number): string {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()
}

function formatExpiryLabel(iso: string): string {
  const diffMs = new Date(iso).getTime() - Date.now()
  if (diffMs <= 0) return 'expirando...'
  const diffMin = Math.round(diffMs / 60000)
  if (diffMin < 60) return `expira em ${diffMin} min`
  const diffH = Math.round(diffMin / 60)
  if (diffH < 24) return `expira em ${diffH}h`
  const diffD = Math.round(diffH / 24)
  return `expira em ${diffD}d`
}

// ── Zod schemas ───────────────────────────────────────────────────────────────
const schema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  email: z.string().email('Email inválido'),
  phone: z.string().optional(),
  mrrValue: z.coerce.number().min(0, 'Valor inválido'),
  setupFee: z.coerce.number().min(0, 'Valor inválido'),
  adminName: z.string().min(1, 'Nome do admin obrigatório'),
  adminEmail: z.string().email('Email do admin inválido'),
  adminPassword: z.string().min(6, 'Mínimo 6 caracteres'),
})
type FormData = z.infer<typeof schema>

const editSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  phone: z.string().optional(),
  mrrValue: z.coerce.number().min(0, 'Valor inválido'),
  setupFee: z.coerce.number().min(0, 'Valor inválido'),
})
type EditForm = z.infer<typeof editSchema>

const editUserSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  role: z.enum(['ADMIN', 'OPERATOR']),
  active: z.boolean(),
  password: z.string().optional().refine((v) => !v || v.length >= 6, 'Mínimo 6 caracteres'),
})
type EditUserForm = z.infer<typeof editUserSchema>

// ── Máscara de moeda (R$) ───────────────────────────────────────────────────────

// ── Page ──────────────────────────────────────────────────────────────────────
export default function TenantsPage() {
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [loading, setLoading] = useState(true)
  const [openModal, setOpenModal] = useState(false)
  const [editTenant, setEditTenant] = useState<Tenant | null>(null)
  const [actionId, setActionId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [showAdminPassword, setShowAdminPassword] = useState(false)

  // Modules state for create form
  const [createModules, setCreateModules] = useState<ModulesConfig>(DEFAULT_MODULES_CONFIG)
  // Modules state for edit form
  const [editModules, setEditModules] = useState<ModulesConfig>(DEFAULT_MODULES_CONFIG)

  // Login temporário — create form
  const [createTemporary, setCreateTemporary] = useState(false)
  const [createExpiryHours, setCreateExpiryHours] = useState(24)

  // Login temporário — edit form. `undefined` = não alterar, `null` = tornar
  // permanente (remove expiração), string ISO = nova expiração.
  const [editExpiresAt, setEditExpiresAt] = useState<string | null | undefined>(undefined)
  const [editExtendHours, setEditExtendHours] = useState(24)

  // Users popup (per tenant)
  const [usersTenant, setUsersTenant] = useState<Tenant | null>(null)
  const [tenantUsers, setTenantUsers] = useState<TenantUser[]>([])
  const [usersLoading, setUsersLoading] = useState(false)

  const { register, handleSubmit, reset, control, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { mrrValue: 0, setupFee: 0 },
  })

  const editForm = useForm<EditForm>({ resolver: zodResolver(editSchema) })

  async function openEdit(tenant: Tenant) {
    setEditTenant(tenant)
    setEditModules(parseModulesConfig(tenant.modulesConfig))
    setEditExpiresAt(undefined)
    setEditExtendHours(24)
    editForm.reset({ name: tenant.name, phone: tenant.phone ?? '', mrrValue: tenant.mrrValue, setupFee: tenant.setupFee })
    await loadTenantUsers(tenant)
  }

  async function onEdit(data: EditForm) {
    if (!editTenant) return
    try {
      await superAdminApi.updateTenant(editTenant.id, {
        ...data,
        modulesConfig: JSON.stringify(editModules),
        ...(editExpiresAt !== undefined ? { expiresAt: editExpiresAt } : {}),
      })
      toast.success('Tenant atualizado')
      setEditTenant(null)
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar tenant')
    }
  }

  async function load() {
    try {
      setTenants(await superAdminApi.listTenants())
    } catch {
      toast.error('Erro ao carregar tenants')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return tenants
    return tenants.filter((t) => t.name.toLowerCase().includes(q) || t.email.toLowerCase().includes(q))
  }, [tenants, search])

  async function onSubmit(data: FormData) {
    try {
      const result = await superAdminApi.createTenant({
        ...data,
        modulesConfig: JSON.stringify(createModules),
        expiresAt: createTemporary ? hoursFromNowIso(createExpiryHours) : null,
      })
      const reactivated = (result as Tenant & { reactivated?: boolean }).reactivated
      toast.success(reactivated ? 'Arena reativada com os novos dados' : 'Tenant criado — login do admin já está ativo')
      setOpenModal(false)
      setCreateModules(DEFAULT_MODULES_CONFIG)
      setCreateTemporary(false)
      setCreateExpiryHours(24)
      reset()
      await load()
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Erro ao criar tenant')
    }
  }

  async function handleDelete(tenant: Tenant) {
    setActionId(tenant.id)
    try {
      await superAdminApi.deleteTenant(tenant.id)
      toast.success(`${tenant.name} excluída permanentemente`)
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir tenant')
    } finally {
      setActionId(null)
    }
  }

  async function handleToggle(tenant: Tenant) {
    setActionId(tenant.id)
    try {
      await superAdminApi.toggleTenant(tenant.id, !tenant.active)
      toast.success(tenant.active ? 'Tenant desativado' : 'Tenant ativado')
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao alterar status')
    } finally {
      setActionId(null)
    }
  }

  async function loadTenantUsers(tenant: Tenant) {
    setTenantUsers([])
    setUsersLoading(true)
    try {
      setTenantUsers(await superAdminApi.listTenantUsers(tenant.id))
    } catch {
      toast.error('Erro ao carregar usuários da arena')
    } finally {
      setUsersLoading(false)
    }
  }

  async function openUsers(tenant: Tenant) {
    setUsersTenant(tenant)
    await loadTenantUsers(tenant)
  }

  function handleUserUpdated(updated: TenantUser) {
    setTenantUsers((prev) => prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)))
  }

  const total = tenants.length
  const active = tenants.filter((t) => t.active).length
  const inactive = total - active

  const activeTenants   = useMemo(() => filtered.filter((t) => t.active), [filtered])
  const inactiveTenants = useMemo(() => filtered.filter((t) => !t.active), [filtered])

  return (
    <SuperAdminLayout
      title="Gestão de Tenants"
      subtitle="Gerencie todas as arenas cadastradas na plataforma"
      action={<Button onClick={() => setOpenModal(true)}><Plus size={16} />Novo Tenant</Button>}
    >
      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
        {[
          { label: 'Total de Tenants', value: total,    icon: Building2,    color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20' },
          { label: 'Tenants Ativos',   value: active,   icon: CheckCircle,  color: 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20' },
          { label: 'Tenants Inativos', value: inactive, icon: XCircle,      color: 'text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-900/20' },
        ].map((stat) => (
          <div key={stat.label} className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 flex items-center gap-4">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${stat.color}`}>
              <stat.icon size={20} />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{stat.value}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar arena por nome ou email..."
          className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:border-orange-400 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30 outline-none"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700">
          <Spinner size="md" />
          <span className="text-sm text-gray-400 dark:text-gray-500">Carregando tenants...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400 dark:text-gray-500 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700">
          <Building2 size={40} className="opacity-30" />
          <p className="text-sm">{search ? 'Nenhuma arena encontrada' : 'Nenhum tenant cadastrado ainda'}</p>
          {!search && <Button variant="secondary" onClick={() => setOpenModal(true)}>Criar primeiro tenant</Button>}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section>
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle size={16} className="text-green-600 dark:text-green-400" />
              <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Ativos</h2>
              <span className="text-xs font-medium text-green-700 dark:text-green-400 bg-green-100 dark:bg-green-900/30 px-2 py-0.5 rounded-full">{activeTenants.length}</span>
            </div>
            <div className="flex flex-col gap-3">
              {activeTenants.length === 0
                ? <p className="text-sm text-gray-400 dark:text-gray-500 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-6 text-center">Nenhuma arena ativa</p>
                : activeTenants.map((tenant) => (
                    <TenantCard key={tenant.id} tenant={tenant} busy={actionId === tenant.id}
                      onOpenUsers={() => openUsers(tenant)} onEdit={() => openEdit(tenant)} onToggle={() => handleToggle(tenant)} onDelete={() => handleDelete(tenant)} />
                  ))
              }
            </div>
          </section>

          <section>
            <div className="flex items-center gap-2 mb-3">
              <XCircle size={16} className="text-red-500 dark:text-red-400" />
              <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Inativos</h2>
              <span className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30 px-2 py-0.5 rounded-full">{inactiveTenants.length}</span>
            </div>
            <div className="flex flex-col gap-3">
              {inactiveTenants.length === 0
                ? <p className="text-sm text-gray-400 dark:text-gray-500 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-6 text-center">Nenhuma arena inativa</p>
                : inactiveTenants.map((tenant) => (
                    <TenantCard key={tenant.id} tenant={tenant} busy={actionId === tenant.id}
                      onOpenUsers={() => openUsers(tenant)} onEdit={() => openEdit(tenant)} onToggle={() => handleToggle(tenant)} onDelete={() => handleDelete(tenant)} />
                  ))
              }
            </div>
          </section>
        </div>
      )}

      {/* ── Create modal ── */}
      <Modal
        open={openModal}
        onClose={() => { setOpenModal(false); reset(); setCreateModules(DEFAULT_MODULES_CONFIG); setCreateTemporary(false); setCreateExpiryHours(24) }}
        title="Novo Tenant"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setOpenModal(false); reset(); setCreateModules(DEFAULT_MODULES_CONFIG); setCreateTemporary(false); setCreateExpiryHours(24) }}>Cancelar</Button>
            <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>Criar Tenant</Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {/* Arena data */}
          <div>
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-3">Dados da Arena</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Nome da Arena</label>
                <input {...register('name')} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="Arena XYZ" />
                {errors.name && <p className="text-xs text-red-500">{errors.name.message}</p>}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Email da Arena</label>
                <input {...register('email')} type="email" className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="arena@email.com" />
                {errors.email && <p className="text-xs text-red-500">{errors.email.message}</p>}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Telefone (opcional)</label>
                <input {...register('phone')} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="(11) 99999-9999" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Valor MRR (mensal)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 dark:text-gray-500">R$</span>
                  <Controller
                    control={control}
                    name="mrrValue"
                    render={({ field }) => (
                      <input
                        inputMode="numeric"
                        value={formatBRLInput(field.value)}
                        onChange={(e) => field.onChange(parseBRLInput(e.target.value))}
                        className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 pl-9 pr-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                        placeholder="0,00"
                      />
                    )}
                  />
                </div>
                {errors.mrrValue && <p className="text-xs text-red-500">{errors.mrrValue.message}</p>}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Valor de Implantação</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 dark:text-gray-500">R$</span>
                  <Controller
                    control={control}
                    name="setupFee"
                    render={({ field }) => (
                      <input
                        inputMode="numeric"
                        value={formatBRLInput(field.value)}
                        onChange={(e) => field.onChange(parseBRLInput(e.target.value))}
                        className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 pl-9 pr-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                        placeholder="0,00"
                      />
                    )}
                  />
                </div>
                {errors.setupFee && <p className="text-xs text-red-500">{errors.setupFee.message}</p>}
              </div>
            </div>
          </div>

          {/* Modules */}
          <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
            <ModulePicker value={createModules} onChange={setCreateModules} />
          </div>

          {/* Admin user */}
          <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-1">Admin da Arena</p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mb-3">Este será o login de acesso da arena ao sistema</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Nome do Administrador</label>
                <input {...register('adminName')} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="João Silva" />
                {errors.adminName && <p className="text-xs text-red-500">{errors.adminName.message}</p>}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Email de Login</label>
                <input {...register('adminEmail')} type="email" className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="admin@arena.com" />
                {errors.adminEmail && <p className="text-xs text-red-500">{errors.adminEmail.message}</p>}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Senha de Login</label>
                <div className="relative">
                  <input {...register('adminPassword')} type={showAdminPassword ? 'text' : 'password'} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 pl-3 pr-10 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="••••••" />
                  <button type="button" tabIndex={-1} onClick={() => setShowAdminPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
                    {showAdminPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.adminPassword && <p className="text-xs text-red-500">{errors.adminPassword.message}</p>}
              </div>
            </div>
          </div>

          {/* Login temporário */}
          <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 accent-orange-500"
                checked={createTemporary}
                onChange={(e) => setCreateTemporary(e.target.checked)}
              />
              <Timer size={15} className="text-orange-500" />
              Login temporário
            </label>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 mb-3">
              Ao expirar, esta arena e todos os seus dados são excluídos automaticamente da plataforma.
            </p>
            {createTemporary && (
              <div className="flex flex-col gap-1 max-w-xs">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Duração do acesso</label>
                <select
                  value={createExpiryHours}
                  onChange={(e) => setCreateExpiryHours(Number(e.target.value))}
                  className="w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                >
                  {TEMP_DURATION_OPTIONS.map((opt) => (
                    <option key={opt.hours} value={opt.hours}>{opt.label}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* ── Edit modal ── */}
      <Modal
        open={!!editTenant}
        onClose={() => setEditTenant(null)}
        title={`Editar — ${editTenant?.name ?? ''}`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditTenant(null)}>Cancelar</Button>
            <Button onClick={editForm.handleSubmit(onEdit)} loading={editForm.formState.isSubmitting}>Salvar</Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1 sm:col-span-2">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Nome da Arena</label>
              <input {...editForm.register('name')} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" />
              {editForm.formState.errors.name && <p className="text-xs text-red-500">{editForm.formState.errors.name.message}</p>}
            </div>
            <div className="flex flex-col gap-1 sm:col-span-2">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Telefone</label>
              <input {...editForm.register('phone')} className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" placeholder="(11) 99999-9999" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Valor MRR (mensal)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 dark:text-gray-500">R$</span>
                <Controller
                  control={editForm.control}
                  name="mrrValue"
                  render={({ field }) => (
                    <input
                      inputMode="numeric"
                      value={formatBRLInput(field.value)}
                      onChange={(e) => field.onChange(parseBRLInput(e.target.value))}
                      className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 pl-9 pr-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                      placeholder="0,00"
                    />
                  )}
                />
              </div>
              {editForm.formState.errors.mrrValue && <p className="text-xs text-red-500">{editForm.formState.errors.mrrValue.message}</p>}
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Valor de Implantação</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 dark:text-gray-500">R$</span>
                <Controller
                  control={editForm.control}
                  name="setupFee"
                  render={({ field }) => (
                    <input
                      inputMode="numeric"
                      value={formatBRLInput(field.value)}
                      onChange={(e) => field.onChange(parseBRLInput(e.target.value))}
                      className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 pl-9 pr-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                      placeholder="0,00"
                    />
                  )}
                />
              </div>
              {editForm.formState.errors.setupFee && <p className="text-xs text-red-500">{editForm.formState.errors.setupFee.message}</p>}
            </div>
          </div>

          <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
            <ModulePicker value={editModules} onChange={setEditModules} />
          </div>

          {/* Login temporário */}
          <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-3 flex items-center gap-1.5"><Timer size={13} />Login temporário</p>
            {(() => {
              const effective = editExpiresAt === undefined ? (editTenant?.trialExpiresAt ?? null) : editExpiresAt
              return effective ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-2 rounded-lg bg-orange-50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-800/60 px-3 py-2">
                    <Clock size={15} className="text-orange-600 dark:text-orange-400 shrink-0" />
                    <p className="text-sm text-orange-800 dark:text-orange-300">
                      Acesso expira em <strong>{new Date(effective).toLocaleString('pt-BR')}</strong> ({formatExpiryLabel(effective)}) — a arena será excluída automaticamente.
                    </p>
                  </div>
                  <div className="flex items-end gap-2">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Estender por</label>
                      <select
                        value={editExtendHours}
                        onChange={(e) => setEditExtendHours(Number(e.target.value))}
                        className="rounded-lg border border-gray-300 dark:border-gray-600 px-2.5 py-1.5 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-200"
                      >
                        {TEMP_DURATION_OPTIONS.map((opt) => (
                          <option key={opt.hours} value={opt.hours}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditExpiresAt(hoursFromNowIso(editExtendHours))}
                      className="text-xs font-medium px-3 py-1.5 rounded-lg bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 hover:bg-orange-200 dark:hover:bg-orange-900/50 transition-colors"
                    >
                      Estender a partir de agora
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditExpiresAt(null)}
                      className="text-xs font-medium px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                    >
                      Tornar permanente
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-end gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Definir acesso temporário</label>
                    <select
                      value={editExtendHours}
                      onChange={(e) => setEditExtendHours(Number(e.target.value))}
                      className="rounded-lg border border-gray-300 dark:border-gray-600 px-2.5 py-1.5 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-200"
                    >
                      {TEMP_DURATION_OPTIONS.map((opt) => (
                        <option key={opt.hours} value={opt.hours}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditExpiresAt(hoursFromNowIso(editExtendHours))}
                    className="text-xs font-medium px-3 py-1.5 rounded-lg bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 hover:bg-orange-200 dark:hover:bg-orange-900/50 transition-colors"
                  >
                    Aplicar
                  </button>
                </div>
              )
            })()}
          </div>

          <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-3">Usuários da Arena</p>
            {usersLoading ? (
              <div className="flex items-center justify-center py-6 gap-3">
                <Spinner size="sm" />
                <span className="text-sm text-gray-400 dark:text-gray-500">Carregando usuários...</span>
              </div>
            ) : tenantUsers.length === 0 ? (
              <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-4">Nenhum usuário cadastrado nesta arena</p>
            ) : (
              <div className="flex flex-col gap-2">
                {tenantUsers.map((u) => (
                  <TenantUserRow key={u.id} user={u} onUpdated={handleUserUpdated} />
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* ── Tenant users popup ── */}
      <Modal
        open={!!usersTenant}
        onClose={() => setUsersTenant(null)}
        title={`Usuários — ${usersTenant?.name ?? ''}`}
        size="md"
        footer={<Button variant="secondary" onClick={() => setUsersTenant(null)}>Fechar</Button>}
      >
        {usersLoading ? (
          <div className="flex items-center justify-center py-10 gap-3">
            <Spinner size="md" />
            <span className="text-sm text-gray-400 dark:text-gray-500">Carregando usuários...</span>
          </div>
        ) : tenantUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 gap-3 text-gray-400 dark:text-gray-500">
            <Users size={36} className="opacity-30" />
            <p className="text-sm">Nenhum usuário cadastrado nesta arena</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {tenantUsers.map((u) => (
              <TenantUserRow key={u.id} user={u} onUpdated={handleUserUpdated} />
            ))}
          </div>
        )}
      </Modal>
    </SuperAdminLayout>
  )
}

// ── TenantUserRow (view + inline edit) ─────────────────────────────────────────
function TenantUserRow({ user, onUpdated }: { user: TenantUser; onUpdated: (u: TenantUser) => void }) {
  const [editing, setEditing] = useState(false)
  const form = useForm<EditUserForm>({ resolver: zodResolver(editUserSchema) })

  function startEdit() {
    form.reset({ name: user.name, role: user.role, active: user.active, password: '' })
    setEditing(true)
  }

  async function onSave(data: EditUserForm) {
    try {
      const updated = await superAdminApi.updateUser(user.id, {
        name: data.name,
        role: data.role,
        active: data.active,
        ...(data.password ? { password: data.password } : {}),
      })
      toast.success('Usuário atualizado')
      onUpdated(updated)
      setEditing(false)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar usuário')
    }
  }

  if (editing) {
    return (
      <div className="rounded-xl border border-orange-200 dark:border-orange-800/60 bg-orange-50/40 dark:bg-orange-900/10 px-4 py-3 flex flex-col gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Nome</label>
            <input {...form.register('name')} className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-2.5 py-1.5 text-sm outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-200" />
            {form.formState.errors.name && <p className="text-xs text-red-500">{form.formState.errors.name.message}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Função</label>
            <select {...form.register('role')} className="rounded-lg border border-gray-300 dark:border-gray-600 px-2.5 py-1.5 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-200">
              <option value="OPERATOR">Operador</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
        </div>
        <Input label="Nova senha (opcional)" type="password" placeholder="Deixe em branco para manter" {...form.register('password')} error={form.formState.errors.password?.message} />
        <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 accent-orange-500" {...form.register('active')} />
          Usuário ativo
        </label>
        <div className="flex justify-end gap-2">
          <button onClick={() => setEditing(false)} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
            Cancelar
          </button>
          <button
            onClick={form.handleSubmit(onSave)}
            disabled={form.formState.isSubmitting}
            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-orange-500 text-white hover:bg-orange-600 transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            {form.formState.isSubmitting && <Spinner size="sm" />}
            Salvar
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3">
      <div className="w-9 h-9 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center shrink-0">
        {user.role === 'ADMIN' ? <Shield size={15} className="text-blue-600 dark:text-blue-400" /> : <UserIcon size={15} className="text-gray-500 dark:text-gray-400" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{user.name}</p>
        <p className="text-xs text-gray-400 dark:text-gray-500 flex items-center gap-1 truncate"><Mail size={11} /> {user.email}</p>
      </div>
      <span className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${user.role === 'ADMIN' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'}`}>
        {user.role === 'ADMIN' ? 'Admin' : 'Operador'}
      </span>
      <span className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${user.active ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${user.active ? 'bg-green-500' : 'bg-red-400'}`} />
        {user.active ? 'Ativo' : 'Inativo'}
      </span>
      <button onClick={startEdit} className="shrink-0 p-1.5 rounded-lg text-gray-400 dark:text-gray-500 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors" title="Editar usuário">
        <Pencil size={14} />
      </button>
    </div>
  )
}

// ── TenantCard ────────────────────────────────────────────────────────────────
interface TenantCardProps {
  tenant: Tenant
  busy: boolean
  onOpenUsers: () => void
  onEdit: () => void
  onToggle: () => void
  onDelete?: () => void
}

function TenantCard({ tenant, busy, onOpenUsers, onEdit, onToggle, onDelete }: TenantCardProps) {
  const [confirmAction, setConfirmAction] = useState<'delete' | 'toggle' | null>(null)
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const modules = parseModulesConfig(tenant.modulesConfig)
  const adminCount    = modules.admin.length
  const operatorCount = modules.operator.length

  function closeConfirm() {
    setConfirmAction(null)
    setDeleteConfirmText('')
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpenUsers}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpenUsers() } }}
      className="relative text-left bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-4 hover:border-orange-300 dark:hover:border-orange-700 hover:shadow-sm transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-200"
    >
      {/* Confirm delete overlay */}
      {confirmAction === 'delete' && (
        <div
          className="absolute inset-0 z-10 bg-white/95 dark:bg-gray-900/95 rounded-xl flex flex-col items-center justify-center gap-3 px-6"
          onClick={(e) => e.stopPropagation()}
        >
          <Trash2 size={20} className="text-red-500" />
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 text-center">Excluir "{tenant.name}"?</p>
          <p className="text-xs text-gray-400 dark:text-gray-500 text-center">Todos os dados da arena serão removidos permanentemente.</p>
          {tenant.active && (
            <p className="text-xs font-medium text-red-500 text-center">Esta arena está ativa — os usuários dela perderão o acesso imediatamente.</p>
          )}
          <div className="flex flex-col gap-1 w-full max-w-xs">
            <label className="text-xs text-gray-500 dark:text-gray-400 text-center">Digite <strong>{tenant.name}</strong> para confirmar</label>
            <input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-2.5 py-1.5 text-sm text-center focus:border-red-400 focus:ring-1 focus:ring-red-200 outline-none"
              placeholder={tenant.name}
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={closeConfirm}
              className="text-xs font-medium px-4 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={() => { closeConfirm(); onDelete?.() }}
              disabled={busy || deleteConfirmText !== tenant.name}
              className="text-xs font-medium px-4 py-1.5 rounded-lg bg-red-500 text-white hover:bg-red-600 transition-colors disabled:opacity-50 inline-flex items-center gap-1"
            >
              {busy ? <Spinner size="sm" /> : <><Trash2 size={12} />Confirmar exclusão</>}
            </button>
          </div>
        </div>
      )}

      {/* Confirm deactivate overlay */}
      {confirmAction === 'toggle' && (
        <div
          className="absolute inset-0 z-10 bg-white/95 dark:bg-gray-900/95 rounded-xl flex flex-col items-center justify-center gap-3 px-6"
          onClick={(e) => e.stopPropagation()}
        >
          <XCircle size={20} className="text-red-500" />
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 text-center">Desativar "{tenant.name}"?</p>
          <p className="text-xs text-gray-400 dark:text-gray-500 text-center">Os usuários dessa arena perdem o acesso ao sistema imediatamente.</p>
          <div className="flex gap-2">
            <button
              onClick={closeConfirm}
              className="text-xs font-medium px-4 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={() => { closeConfirm(); onToggle() }}
              disabled={busy}
              className="text-xs font-medium px-4 py-1.5 rounded-lg bg-red-500 text-white hover:bg-red-600 transition-colors disabled:opacity-50 inline-flex items-center gap-1"
            >
              {busy ? <Spinner size="sm" /> : 'Confirmar desativação'}
            </button>
          </div>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{tenant.name}</p>
          <p className="text-xs text-gray-400 dark:text-gray-500 truncate">{tenant.email}</p>
        </div>
        <span className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${tenant.active ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${tenant.active ? 'bg-green-500' : 'bg-red-400'}`} />
          {tenant.active ? 'Ativo' : 'Inativo'}
        </span>
      </div>

      {tenant.trialExpiresAt && (
        <div className="flex items-center gap-1.5 mt-2 text-xs font-medium text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800/60 rounded-md px-2 py-1 w-fit">
          <Clock size={12} />
          Login temporário — {formatExpiryLabel(tenant.trialExpiresAt)}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-gray-500 dark:text-gray-400">
        <span className="inline-flex items-center gap-1"><Users size={12} /> {tenant._count?.users ?? 0} usuário(s)</span>
        <span className="font-medium text-green-600 dark:text-green-400">{formatCurrency(tenant.mrrValue)}/mês</span>
        <span>{new Date(tenant.createdAt).toLocaleDateString('pt-BR')}</span>
      </div>

      {/* Módulos summary */}
      <div className="flex items-center gap-2 mt-2">
        <span className="text-xs text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-md px-2 py-0.5">
          Admin: {adminCount} módulo{adminCount !== 1 ? 's' : ''}
        </span>
        <span className="text-xs text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-md px-2 py-0.5">
          Operador: {operatorCount} módulo{operatorCount !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-800" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={onEdit}
          className="text-xs font-medium px-3 py-1.5 rounded-lg text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors inline-flex items-center gap-1"
        >
          <Pencil size={12} />Editar
        </button>
        <button
          onClick={() => (tenant.active ? setConfirmAction('toggle') : onToggle())}
          disabled={busy}
          className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50 ${
            tenant.active ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30' : 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30'
          }`}
        >
          {busy ? <Spinner size="sm" /> : tenant.active ? 'Desativar' : 'Ativar'}
        </button>
        {onDelete && (
          <button
            onClick={() => setConfirmAction('delete')}
            disabled={busy}
            className="text-xs font-medium px-3 py-1.5 rounded-lg text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors disabled:opacity-50 inline-flex items-center gap-1"
          >
            <Trash2 size={12} />Excluir
          </button>
        )}
        <span className="ml-auto text-xs text-orange-500 font-medium whitespace-nowrap">Ver usuários →</span>
      </div>
    </div>
  )
}
