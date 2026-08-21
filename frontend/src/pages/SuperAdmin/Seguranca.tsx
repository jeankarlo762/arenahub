import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { KeyRound, ShieldAlert, Eye, EyeOff, Trash2, Check } from 'lucide-react'
import * as superAdminApi from '../../api/superadmin.api'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { errMsg } from '../../utils/apiError'
import { SuperAdminLayout } from './SuperAdminLayout'

const KEY_REQUIREMENTS = [
  { label: 'Mínimo 12 caracteres', test: (k: string) => k.length >= 12 },
  { label: 'Uma letra maiúscula', test: (k: string) => /[A-Z]/.test(k) },
  { label: 'Uma letra minúscula', test: (k: string) => /[a-z]/.test(k) },
  { label: 'Um número', test: (k: string) => /[0-9]/.test(k) },
  { label: 'Um símbolo (ex: !@#$%)', test: (k: string) => /[^A-Za-z0-9]/.test(k) },
]

function keyMissingRequirements(k: string): string[] {
  return KEY_REQUIREMENTS.filter((r) => !r.test(k)).map((r) => r.label)
}

export default function SegurancaPage() {
  const [loading, setLoading] = useState(true)
  const [configured, setConfigured] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)

  const [key, setKey] = useState('')
  const [confirmKey, setConfirmKey] = useState('')
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const s = await superAdminApi.getMasterKeyStatus()
      setConfigured(s.configured)
      setUpdatedAt(s.updatedAt)
    } catch {
      toast.error('Erro ao carregar status da master key')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function handleSave() {
    const missing = keyMissingRequirements(key)
    if (missing.length) { toast.error(`A senha mestra precisa ter: ${missing.join(', ')}`); return }
    if (key !== confirmKey) { toast.error('As senhas não coincidem'); return }
    setSaving(true)
    try {
      await superAdminApi.setMasterKey(key)
      toast.success('Master key salva')
      setKey(''); setConfirmKey('')
      load()
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Erro ao salvar master key')
    } finally {
      setSaving(false)
    }
  }

  async function handleRemove() {
    if (!confirm('Remover a master key? O acesso de suporte por senha mestra deixará de funcionar.')) return
    setRemoving(true)
    try {
      await superAdminApi.removeMasterKey()
      toast.success('Master key removida')
      load()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover master key')
    } finally {
      setRemoving(false)
    }
  }

  return (
    <SuperAdminLayout title="Segurança" subtitle="Senha mestra de acesso (master key)">
      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3">
          <Spinner size="md" />
          <span className="text-sm text-gray-400 dark:text-gray-500">Carregando...</span>
        </div>
      ) : (
        <div className="flex flex-col gap-6 max-w-2xl">
          {/* Aviso */}
          <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/60 rounded-xl p-4 flex items-start gap-3">
            <ShieldAlert size={20} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-800 dark:text-amber-300">
              <p className="font-semibold mb-1">Acesso poderoso — use com cuidado</p>
              <p>
                A master key é uma senha única que permite entrar em <strong>qualquer conta</strong> do sistema
                (informando o email do usuário e esta senha no lugar da senha dele). É destinada a suporte.
                Todo acesso via master key fica registrado na <strong>auditoria</strong>.
              </p>
            </div>
          </div>

          {/* Status */}
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 flex items-center gap-4">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${configured ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500'}`}>
              <KeyRound size={20} />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {configured ? 'Master key configurada' : 'Nenhuma master key configurada'}
              </p>
              {configured && updatedAt && (
                <p className="text-xs text-gray-400 dark:text-gray-500">Atualizada em {new Date(updatedAt).toLocaleString('pt-BR')}</p>
              )}
            </div>
            {configured && (
              <Button variant="ghost" onClick={handleRemove} loading={removing}>
                <Trash2 size={15} className="text-red-500" /> Remover
              </Button>
            )}
          </div>

          {/* Form */}
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 flex flex-col gap-4">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{configured ? 'Atualizar master key' : 'Definir master key'}</h2>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Senha mestra</label>
              <div className="relative">
                <input
                  type={show ? 'text' : 'password'}
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder="Mínimo 12 caracteres, com maiúscula, minúscula, número e símbolo"
                  className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 pr-10 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                />
                <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300" tabIndex={-1}>
                  {show ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {key && (
                <ul className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                  {KEY_REQUIREMENTS.map((r) => {
                    const ok = r.test(key)
                    return (
                      <li key={r.label} className={`text-xs ${ok ? 'text-green-600 dark:text-green-400' : 'text-gray-400 dark:text-gray-500'}`}>
                        {ok ? 'OK' : '—'} {r.label}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Confirmar senha mestra</label>
              <input
                type={show ? 'text' : 'password'}
                value={confirmKey}
                onChange={(e) => setConfirmKey(e.target.value)}
                placeholder="Repita a senha"
                className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
              />
            </div>

            <div>
              <Button onClick={handleSave} loading={saving} disabled={!key || !confirmKey}>
                <Check size={15} /> {configured ? 'Atualizar master key' : 'Salvar master key'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
