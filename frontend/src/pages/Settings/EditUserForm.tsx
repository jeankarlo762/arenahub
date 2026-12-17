import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import api from '../../api/axios'
import { errMsg } from '../../utils/apiError'
import type { User } from '../../types/auth'
import { formatPersonName } from '../../utils/format'

const schema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  role: z.enum(['ADMIN', 'OPERATOR']),
  password: z.string().optional().refine((v) => !v || v.length >= 6, 'Mínimo 6 caracteres'),
})

type FormData = z.infer<typeof schema>

interface EditUserFormProps {
  user: User | null
  onClose: () => void
  onSuccess: () => void
  /** Único ADMIN ativo restante do tenant — trava o campo de perfil pra não deixar a arena sem administrador. */
  lockRole?: boolean
}

export function EditUserForm({ user, onClose, onSuccess, lockRole }: EditUserFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) })

  useEffect(() => {
    if (user) reset({ name: user.name, role: user.role === 'ADMIN' ? 'ADMIN' : 'OPERATOR', password: '' })
  }, [user, reset])

  async function onSubmit(data: FormData) {
    if (!user) return
    if (lockRole && data.role !== 'ADMIN') {
      toast.error('Este é o único administrador ativo da arena — rebaixe-o só depois de promover outro usuário')
      return
    }
    try {
      await api.patch(`/users/${user.id}`, {
        name: data.name,
        role: data.role,
        ...(data.password ? { password: data.password } : {}),
      })
      toast.success('Usuário atualizado')
      onSuccess()
      onClose()
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar usuário')
    }
  }

  return (
    <Modal
      open={!!user}
      onClose={onClose}
      title={`Editar — ${user?.name ?? ''}`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>Salvar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-xs text-fg-muted">{user?.email}</p>
        <Input label="Nome" error={errors.name?.message} {...register('name', { onBlur: (e) => setValue('name', formatPersonName(e.target.value)) })} />
        <Select
          label="Perfil"
          options={[
            { value: 'OPERATOR', label: 'Operador' },
            { value: 'ADMIN', label: 'Administrador' },
          ]}
          error={errors.role?.message}
          disabled={lockRole}
          {...register('role')}
        />
        {lockRole && (
          <p className="text-xs text-fg-muted -mt-2">
            Único administrador ativo da arena — promova outro usuário antes de alterar este perfil.
          </p>
        )}
        <Input
          label="Nova Senha (opcional)"
          type="password"
          placeholder="Deixe em branco para não alterar"
          error={errors.password?.message}
          {...register('password')}
        />
      </div>
    </Modal>
  )
}
