import { useEffect, useState } from 'react'
import { User as UserIcon, Mail, Phone, ShieldCheck, Loader2, Sun, Moon } from 'lucide-react'
import toast from 'react-hot-toast'
import { Layout } from '../../components/layout/Layout'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { formatPhone, formatPersonName } from '../../utils/format'
import { useAuthStore } from '../../store/auth.store'
import { useUIStore } from '../../store/ui.store'
import * as authApi from '../../api/auth.api'

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrador',
  OPERATOR: 'Operador',
}

export default function AccountPage() {
  const setUser = useAuthStore((s) => s.setUser)
  const { darkMode, toggleDarkMode } = useUIStore()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('')

  useEffect(() => {
    authApi.getMe()
      .then((u) => {
        const parts = (u.name ?? '').trim().split(/\s+/)
        setFirstName(parts[0] ?? '')
        setLastName(parts.slice(1).join(' '))
        setPhone(formatPhone(u.phone ?? ''))
        setEmail(u.email)
        setRole(u.role)
      })
      .catch(() => toast.error('Erro ao carregar dados da conta'))
      .finally(() => setLoading(false))
  }, [])

  async function handleSave() {
    if (!firstName.trim()) {
      toast.error('Informe seu nome')
      return
    }
    setSaving(true)
    try {
      const name = `${firstName.trim()} ${lastName.trim()}`.trim()
      const updated = await authApi.updateMe({ name, phone: phone.trim() })
      setUser({ id: updated.id, name: updated.name, email: updated.email, role: updated.role })
      toast.success('Conta atualizada')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message
      toast.error(msg ?? 'Erro ao salvar')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Layout title="Minha conta" subtitle="Seus dados de acesso">
      {loading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" className="text-link" /></div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="bg-surface rounded-2xl border border-border overflow-hidden">
            <div className="flex items-center gap-4 px-6 py-5 border-b border-border">
              <div className="w-12 h-12 rounded-full bg-primary-soft flex items-center justify-center shrink-0">
                <span className="text-lg font-semibold text-primary-soft-fg">
                  {(firstName[0] ?? '') + (lastName[0] ?? '')}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold tracking-tight text-fg truncate">
                  {firstName} {lastName}
                </p>
                <p className="text-sm text-fg-muted truncate">{email}</p>
              </div>
            </div>

            <div className="px-6 py-5 flex flex-col gap-4">
              <h2 className="text-sm font-semibold tracking-tight text-fg">Dados pessoais</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Nome *"
                  placeholder="João"
                  icon={<UserIcon size={15} />}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  onBlur={(e) => setFirstName(formatPersonName(e.target.value))}
                />
                <Input
                  label="Sobrenome (opcional)"
                  placeholder="Silva"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  onBlur={(e) => setLastName(formatPersonName(e.target.value, { surname: true }))}
                />
              </div>

              <Input
                label="Telefone"
                placeholder="(11) 99999-9999"
                inputMode="tel"
                icon={<Phone size={15} />}
                value={phone}
                onChange={(e) => setPhone(formatPhone(e.target.value))}
              />

              <Input
                label="Email"
                icon={<Mail size={15} />}
                value={email}
                disabled
              />

              <div className="flex justify-end pt-1">
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? <Loader2 size={15} className="animate-spin" /> : null}
                  Salvar alterações
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-5">
            <div className="bg-surface rounded-2xl border border-border p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold tracking-tight text-fg">Papel</h2>
              <div className="flex items-center gap-2 rounded-[10px] border border-border bg-surface-hover px-3 py-2.5">
                <ShieldCheck size={15} className="text-link" />
                <span className="text-sm text-fg">{ROLE_LABELS[role] ?? role}</span>
              </div>
            </div>

            <div className="bg-surface rounded-2xl border border-border p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold tracking-tight text-fg">Aparência</h2>
              <div className="inline-flex rounded-lg border border-border p-0.5 bg-surface-hover self-start">
                {([['light', 'Claro', Sun], ['dark', 'Escuro', Moon]] as const).map(([value, label, Icon]) => {
                  const active = (value === 'dark') === darkMode
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => { if (!active) toggleDarkMode() }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        active ? 'bg-primary-500 text-on-brand' : 'text-fg-muted hover:text-fg'
                      }`}
                    >
                      <Icon size={13} /> {label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}
