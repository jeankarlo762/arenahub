import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Plug, Eye, EyeOff, Check, Copy, Info, CheckCircle2 } from 'lucide-react'
import * as integrationsApi from '../../../api/integrations.api'
import type { ZapSignConfig } from '../../../api/integrations.api'
import { Spinner } from '../../../components/ui/Spinner'
import { Button } from '../../../components/ui/Button'
import { errMsg } from '../../../utils/apiError'
import { SuperAdminLayout } from '../SuperAdminLayout'

const inputCls =
  'w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none'

// URL do webhook (no backend) que o ZapSign deve chamar ao assinar.
function webhookUrl(): string {
  const base = import.meta.env.VITE_API_URL || 'http://localhost:3001'
  return `${base.replace(/\/$/, '')}/api/zapsign/webhook`
}

export function ZapSignContent() {
  const [loading, setLoading] = useState(true)
  const [cfg, setCfg] = useState<ZapSignConfig | null>(null)
  const [apiToken, setApiToken] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [sandbox, setSandbox] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    integrationsApi.getZapSignConfig()
      .then((z) => { setCfg(z); setSandbox(z.sandbox) })
      .catch(() => toast.error('Erro ao carregar integração'))
      .finally(() => setLoading(false))
  }, [])

  async function handleSave() {
    setSaving(true)
    try {
      const c = await integrationsApi.setZapSignConfig({
        ...(apiToken.trim() ? { apiToken: apiToken.trim() } : {}),
        sandbox,
      })
      setCfg(c); setApiToken('')
      toast.success('Integração salva')
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Erro ao salvar')
    } finally {
      setSaving(false)
    }
  }

  function copyWebhook() {
    navigator.clipboard.writeText(webhookUrl()).then(() => toast.success('URL do webhook copiada'))
  }

  return (
    <>
      {loading || !cfg ? (
        <div className="flex items-center justify-center py-16 gap-3"><Spinner size="md" /><span className="text-sm text-gray-400 dark:text-gray-500">Carregando...</span></div>
      ) : (
        <div className="flex flex-col gap-6 max-w-2xl">
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${cfg.configured ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500'}`}>
                <Plug size={20} />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">ZapSign — Assinatura eletrônica</p>
                <p className="text-xs text-gray-400 dark:text-gray-500">Usado para enviar contratos e coletar a assinatura online.</p>
              </div>
              {cfg.configured && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 inline-flex items-center gap-1">
                  <CheckCircle2 size={12} /> Conectado
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Token da API</label>
              <div className="relative">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder={cfg.configured ? '•••••••• (deixe vazio para não alterar)' : 'Cole o token da API do ZapSign'}
                  className={`${inputCls} pr-10`}
                />
                <button type="button" onClick={() => setShowToken((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300" tabIndex={-1}>
                  {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <p className="text-xs text-gray-400 dark:text-gray-500">ZapSign → Configurações → Integrações → Token da API.</p>
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input type="checkbox" checked={sandbox} onChange={(e) => setSandbox(e.target.checked)} className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 accent-orange-500" />
              <span className="text-sm text-gray-700 dark:text-gray-300">Usar ambiente de teste (sandbox)</span>
            </label>

            <div>
              <Button onClick={handleSave} loading={saving}><Check size={15} /> Salvar</Button>
            </div>
          </div>

          <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/60 rounded-xl p-4 flex items-start gap-3">
            <Info size={18} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div className="text-sm text-blue-800 dark:text-blue-300 flex-1">
              <p className="font-semibold mb-1">Configure o webhook no ZapSign</p>
              <p className="text-blue-700 dark:text-blue-400 mb-2">
                No ZapSign, em <strong>Configurações → Webhooks</strong>, adicione a URL abaixo (evento "documento assinado").
                É isso que dá <strong>baixa automática</strong> no contrato quando o cliente assina.
              </p>
              <div className="flex gap-2">
                <input readOnly value={webhookUrl()} className={`${inputCls} bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400`} />
                <Button variant="secondary" onClick={copyWebhook}><Copy size={15} /></Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default function IntegracoesZapSignPage() {
  return (
    <SuperAdminLayout title="ZapSign" subtitle="Assinatura eletrônica de contratos">
      <ZapSignContent />
    </SuperAdminLayout>
  )
}
