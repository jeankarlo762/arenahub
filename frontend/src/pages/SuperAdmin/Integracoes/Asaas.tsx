import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Eye, EyeOff, Check, CheckCircle2, CreditCard, Wifi } from 'lucide-react'
import * as integrationsApi from '../../../api/integrations.api'
import type { AsaasConfig } from '../../../api/integrations.api'
import { Spinner } from '../../../components/ui/Spinner'
import { Button } from '../../../components/ui/Button'
import { errMsg } from '../../../utils/apiError'
import { SuperAdminLayout } from '../SuperAdminLayout'

const inputCls =
  'w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none'

export function AsaasContent() {
  const [loading, setLoading] = useState(true)
  const [asaas, setAsaas] = useState<AsaasConfig | null>(null)
  const [asaasKey, setAsaasKey] = useState('')
  const [showAsaasKey, setShowAsaasKey] = useState(false)
  const [asaasSandbox, setAsaasSandbox] = useState(true)
  const [savingAsaas, setSavingAsaas] = useState(false)
  const [testingAsaas, setTestingAsaas] = useState(false)

  useEffect(() => {
    integrationsApi.getAsaasConfig()
      .then((a) => { setAsaas(a); setAsaasSandbox(a.sandbox) })
      .catch(() => toast.error('Erro ao carregar integração'))
      .finally(() => setLoading(false))
  }, [])

  async function handleSaveAsaas() {
    setSavingAsaas(true)
    try {
      const a = await integrationsApi.setAsaasConfig({
        ...(asaasKey.trim() ? { apiKey: asaasKey.trim() } : {}),
        sandbox: asaasSandbox,
      })
      setAsaas(a); setAsaasKey('')
      toast.success('Asaas salvo')
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Erro ao salvar')
    } finally {
      setSavingAsaas(false)
    }
  }

  async function handleTestAsaas() {
    setTestingAsaas(true)
    try {
      await integrationsApi.testAsaas()
      toast.success('Conexão com o Asaas OK')
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Falha na conexão (verifique a API key)')
    } finally {
      setTestingAsaas(false)
    }
  }

  return (
    <>
      {loading || !asaas ? (
        <div className="flex items-center justify-center py-16 gap-3"><Spinner size="md" /><span className="text-sm text-gray-400 dark:text-gray-500">Carregando...</span></div>
      ) : (
        <div className="flex flex-col gap-6 max-w-2xl">
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${asaas.configured ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500'}`}>
                <CreditCard size={20} />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Asaas — Pagamentos (PIX, cartão)</p>
                <p className="text-xs text-gray-400 dark:text-gray-500">Cria a subconta de cada arena, base pra futuras cobranças online.</p>
              </div>
              {asaas.configured && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 inline-flex items-center gap-1">
                  <CheckCircle2 size={12} /> Conectado
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">API key (conta raiz da MK)</label>
              <div className="relative">
                <input
                  type={showAsaasKey ? 'text' : 'password'}
                  value={asaasKey}
                  onChange={(e) => setAsaasKey(e.target.value)}
                  placeholder={asaas.configured ? '•••••••• (deixe vazio para não alterar)' : 'Cole a API key do Asaas'}
                  className={`${inputCls} pr-10`}
                />
                <button type="button" onClick={() => setShowAsaasKey((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300" tabIndex={-1}>
                  {showAsaasKey ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <p className="text-xs text-gray-400 dark:text-gray-500">Asaas → Configurações → Integrações → Chave de API.</p>
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input type="checkbox" checked={asaasSandbox} onChange={(e) => setAsaasSandbox(e.target.checked)} className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 accent-orange-500" />
              <span className="text-sm text-gray-700 dark:text-gray-300">Usar ambiente de teste (sandbox)</span>
            </label>

            <div className="flex gap-2">
              <Button onClick={handleSaveAsaas} loading={savingAsaas}><Check size={15} /> Salvar</Button>
              {asaas.configured && (
                <Button variant="secondary" onClick={handleTestAsaas} loading={testingAsaas}><Wifi size={15} /> Testar conexão</Button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default function IntegracoesAsaasPage() {
  return (
    <SuperAdminLayout title="Asaas" subtitle="Pagamentos (PIX, cartão)">
      <AsaasContent />
    </SuperAdminLayout>
  )
}
