import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Eye, EyeOff, Check, CheckCircle2, MessageCircle } from 'lucide-react'
import * as integrationsApi from '../../../api/integrations.api'
import type { WhatsAppCloudGlobalConfig } from '../../../api/integrations.api'
import { Spinner } from '../../../components/ui/Spinner'
import { Button } from '../../../components/ui/Button'
import { errMsg } from '../../../utils/apiError'
import { SuperAdminLayout } from '../SuperAdminLayout'

const inputCls =
  'w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none'

export function WhatsAppCloudContent() {
  const [loading, setLoading] = useState(true)
  const [config, setConfig] = useState<WhatsAppCloudGlobalConfig | null>(null)
  const [appId, setAppId] = useState('')
  const [appSecret, setAppSecret] = useState('')
  const [showSecret, setShowSecret] = useState(false)
  const [configId, setConfigId] = useState('')
  const [verifyToken, setVerifyToken] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    integrationsApi.getWhatsAppCloudGlobalConfig()
      .then((c) => { setConfig(c); setAppId(c.appId ?? ''); setConfigId(c.embeddedSignupConfigId ?? '') })
      .catch(() => toast.error('Erro ao carregar integração'))
      .finally(() => setLoading(false))
  }, [])

  async function handleSave() {
    setSaving(true)
    try {
      const c = await integrationsApi.setWhatsAppCloudGlobalConfig({
        appId: appId.trim(),
        ...(appSecret.trim() ? { appSecret: appSecret.trim() } : {}),
        embeddedSignupConfigId: configId.trim(),
        ...(verifyToken.trim() ? { webhookVerifyToken: verifyToken.trim() } : {}),
      })
      setConfig(c); setAppSecret(''); setVerifyToken('')
      toast.success('WhatsApp Cloud salvo')
    } catch (err: unknown) {
      toast.error(errMsg(err) ?? 'Erro ao salvar')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {loading || !config ? (
        <div className="flex items-center justify-center py-16 gap-3"><Spinner size="md" /><span className="text-sm text-gray-400 dark:text-gray-500">Carregando...</span></div>
      ) : (
        <div className="flex flex-col gap-6 max-w-2xl">
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${config.configured ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500'}`}>
                <MessageCircle size={20} />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">WhatsApp — App oficial (Meta)</p>
                <p className="text-xs text-gray-400 dark:text-gray-500">Necessário só pra Coexistência — cada arena conecta o próprio número por Embedded Signup usando este App.</p>
              </div>
              {config.configured && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 inline-flex items-center gap-1">
                  <CheckCircle2 size={12} /> Configurado
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">App ID</label>
              <input value={appId} onChange={(e) => setAppId(e.target.value)} placeholder="Meta for Developers → seu App → Configurações básicas" className={inputCls} />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">App Secret</label>
              <div className="relative">
                <input
                  type={showSecret ? 'text' : 'password'}
                  value={appSecret}
                  onChange={(e) => setAppSecret(e.target.value)}
                  placeholder={config.configured ? '•••••••• (deixe vazio para não alterar)' : 'Cole o App Secret'}
                  className={`${inputCls} pr-10`}
                />
                <button type="button" onClick={() => setShowSecret((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300" tabIndex={-1}>
                  {showSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Embedded Signup Configuration ID</label>
              <input value={configId} onChange={(e) => setConfigId(e.target.value)} placeholder="Meta App → WhatsApp → Embedded Signup" className={inputCls} />
              <p className="text-xs text-gray-400 dark:text-gray-500">Precisa ter o modo Coexistência habilitado nessa configuração.</p>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Webhook Verify Token</label>
              <input value={verifyToken} onChange={(e) => setVerifyToken(e.target.value)} placeholder="Um valor qualquer — o mesmo cadastrado no App Dashboard" className={inputCls} />
              <p className="text-xs text-gray-400 dark:text-gray-500">Cadastre este mesmo valor como Verify Token na URL de webhook do App: &lt;domínio da API&gt;/api/public/whatsapp-cloud-webhook.</p>
            </div>

            <div className="flex gap-2">
              <Button onClick={handleSave} loading={saving}><Check size={15} /> Salvar</Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default function IntegracoesWhatsAppCloudPage() {
  return (
    <SuperAdminLayout title="WhatsApp Cloud API" subtitle="App oficial da MK, usado pelo método Coexistência">
      <WhatsAppCloudContent />
    </SuperAdminLayout>
  )
}
