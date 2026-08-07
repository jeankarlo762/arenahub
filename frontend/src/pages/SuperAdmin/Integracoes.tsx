import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Plug, Eye, EyeOff, Check, Copy, Info, CheckCircle2 } from 'lucide-react'
import * as integrationsApi from '../../api/integrations.api'
import type { ZapSignConfig } from '../../api/integrations.api'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { SuperAdminLayout } from './SuperAdminLayout'

const inputCls =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none'

// URL do webhook (no backend) que o ZapSign deve chamar ao assinar.
function webhookUrl(): string {
  const base = import.meta.env.VITE_API_URL || 'http://localhost:3001'
  return `${base.replace(/\/$/, '')}/api/zapsign/webhook`
}

export default function IntegracoesPage() {
  const [loading, setLoading] = useState(true)
  const [cfg, setCfg] = useState<ZapSignConfig | null>(null)
  const [apiToken, setApiToken] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [sandbox, setSandbox] = useState(false)
  const [saving, setSaving] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const c = await integrationsApi.getZapSignConfig()
      setCfg(c); setSandbox(c.sandbox)
    } catch {
      toast.error('Erro ao carregar integrações')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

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
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message
      toast.error(msg ?? 'Erro ao salvar')
    } finally {
      setSaving(false)
    }
  }

  function copyWebhook() {
    navigator.clipboard.writeText(webhookUrl()).then(() => toast.success('URL do webhook copiada'))
  }

  return (
    <SuperAdminLayout title="Integrações" subtitle="Conecte serviços externos ao ArenaHub">
      {loading || !cfg ? (
        <div className="flex items-center justify-center py-16 gap-3"><Spinner size="md" /><span className="text-sm text-gray-400">Carregando...</span></div>
      ) : (
        <div className="flex flex-col gap-6 max-w-2xl">
          {/* ZapSign */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${cfg.configured ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-400'}`}>
                <Plug size={20} />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900">ZapSign — Assinatura eletrônica</p>
                <p className="text-xs text-gray-400">Usado para enviar contratos e coletar a assinatura online.</p>
              </div>
              {cfg.configured && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700 inline-flex items-center gap-1">
                  <CheckCircle2 size={12} /> Conectado
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Token da API</label>
              <div className="relative">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder={cfg.configured ? '•••••••• (deixe vazio para não alterar)' : 'Cole o token da API do ZapSign'}
                  className={`${inputCls} pr-10`}
                />
                <button type="button" onClick={() => setShowToken((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600" tabIndex={-1}>
                  {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <p className="text-xs text-gray-400">ZapSign → Configurações → Integrações → Token da API.</p>
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input type="checkbox" checked={sandbox} onChange={(e) => setSandbox(e.target.checked)} className="w-4 h-4 rounded border-gray-300 accent-orange-500" />
              <span className="text-sm text-gray-700">Usar ambiente de teste (sandbox)</span>
            </label>

            <div>
              <Button onClick={handleSave} loading={saving}><Check size={15} /> Salvar</Button>
            </div>
          </div>

          {/* Webhook */}
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
            <Info size={18} className="text-blue-600 shrink-0 mt-0.5" />
            <div className="text-sm text-blue-800 flex-1">
              <p className="font-semibold mb-1">Configure o webhook no ZapSign</p>
              <p className="text-blue-700 mb-2">
                No ZapSign, em <strong>Configurações → Webhooks</strong>, adicione a URL abaixo (evento "documento assinado").
                É isso que dá <strong>baixa automática</strong> no contrato quando o cliente assina.
              </p>
              <div className="flex gap-2">
                <input readOnly value={webhookUrl()} className={`${inputCls} bg-white text-gray-600`} />
                <Button variant="secondary" onClick={copyWebhook}><Copy size={15} /></Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
