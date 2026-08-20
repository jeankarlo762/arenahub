import { useState, useEffect, useCallback } from 'react'
import { Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Table } from '../../components/ui/Table'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { UserForm } from './UserForm'
import api from '../../api/axios'
import type { User } from '../../types/auth'
import { formatDateTime } from '../../utils/date'
import { useAuthStore } from '../../store/auth.store'

export function UsersTab() {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [deactivateTarget, setDeactivateTarget] = useState<User | null>(null)
  const [toggling, setToggling] = useState(false)
  const currentUser = useAuthStore((s) => s.user)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<User[]>('/users')
      setUsers(res.data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function setActive(user: User, active: boolean) {
    setToggling(true)
    try {
      await api.patch(`/users/${user.id}`, { active })
      toast.success(active ? 'Usuário ativado' : 'Usuário desativado')
      setDeactivateTarget(null)
      load()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message
      toast.error(msg ?? 'Erro ao atualizar usuário')
    } finally {
      setToggling(false)
    }
  }

  function toggleActive(user: User) {
    if (!user.active) { setActive(user, true); return }
    if (user.id === currentUser?.id) {
      toast.error('Você não pode desativar sua própria conta')
      return
    }
    setDeactivateTarget(user)
  }

  const columns = [
    { key: 'name', header: 'Nome', cell: (u: User) => <span className="font-medium">{u.name}</span> },
    { key: 'email', header: 'Email', cell: (u: User) => u.email },
    {
      key: 'role',
      header: 'Perfil',
      cell: (u: User) => (
        <Badge label={u.role === 'ADMIN' ? 'Admin' : 'Operador'} status={u.role === 'ADMIN' ? 'CONFIRMED' : 'COMPLETED'} />
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (u: User) => (
        <Badge label={u.active ? 'Ativo' : 'Inativo'} status={u.active ? 'active' : 'inactive'} />
      ),
    },
    { key: 'created', header: 'Criado em', cell: (u: User) => formatDateTime(u.createdAt) },
    {
      key: 'actions',
      header: '',
      cell: (u: User) => (
        <Button variant="ghost" size="sm" onClick={() => toggleActive(u)}>
          {u.active ? 'Desativar' : 'Ativar'}
        </Button>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setFormOpen(true)}>
          <Plus size={14} /> Novo Usuário
        </Button>
      </div>
      <Table columns={columns} data={users} keyExtractor={(u) => u.id} loading={loading} />
      <UserForm open={formOpen} onClose={() => setFormOpen(false)} onSuccess={load} />
      <ConfirmDialog
        open={!!deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => deactivateTarget && setActive(deactivateTarget, false)}
        title="Desativar usuário"
        message={`Deseja desativar "${deactivateTarget?.name}"? O usuário não poderá mais acessar o sistema.`}
        confirmLabel="Desativar"
        loading={toggling}
      />
    </div>
  )
}
