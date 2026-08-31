import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Loader2, MessageCircle, RefreshCw, XCircle, Info, Phone, ShieldCheck, Link2 } from 'lucide-react'
import {
  getWhatsAppStatus, connectWhatsApp, disconnectWhatsApp,
  getWhatsAppConfig, saveWhatsAppConfig,
  type WhatsAppInfo, type WhatsAppConfig,
} from '../../api/whatsapp.api'
import {
  getWhatsAppCloudStatus, saveWhatsAppCloudDeveloper, getEmbeddedSignupParams,
  submitEmbeddedSignupCode, disconnectWhatsAppCloud, type WhatsAppCloudStatus,
} from '../../api/whatsapp-cloud.api'
import { formatPhone } from '../../utils/format'
import { errMsg, getFieldErrors } from '../../utils/apiError'
import toast from 'react-hot-toast'

type ConnectionMethod = 'qr' | 'developer' | 'coexistence'

const METHOD_OPTIONS: { value: ConnectionMethod; label: string }[] = [
  { value: 'qr', label: 'QR Code (não oficial)' },
  { value: 'developer', label: 'API Oficial — Developer' },
  { value: 'coexistence', label: 'API Oficial — Coexistência' },
]

// Carrega o SDK do Facebook uma única vez, sob demanda (só quando alguém
// tenta conectar via Coexistência) — evita puxar script de terceiro à toa.
let fbSdkPromise: Promise<void> | null = null
function loadFacebookSdk(appId: string): Promise<void> {
  if (fbSdkPromise) return fbSdkPromise
  fbSdkPromise = new Promise((resolve) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any
    w.fbAsyncInit = () => {
      w.FB.init({ appId, xfbml: false, version: 'v21.0' })
      resolve()
    }
    const script = document.createElement('script')
    script.src = 'https://connect.facebook.net/pt_BR/sdk.js'
    script.async = true
    script.defer = true
    document.body.appendChild(script)
  })
  return fbSdkPromise
}

const STATUS_CONFIG = {
  connected:    { label: 'Conectado',     color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',  icon: CheckCircle2 },
  connecting:   { label: 'Aguardando QR', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400', icon: Loader2 },
  disconnected: { label: 'Desconectado',  color: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400',        icon: XCircle },
}

const ALL_VARS = [
  { tag: '{nome}',    desc: 'Nome do cliente' },
  { tag: '{arena}',   desc: 'Nome da arena' },
  { tag: '{quadra}',  desc: 'Nome da quadra' },
  { tag: '{data}',    desc: 'Data (DD/MM/AAAA)' },
  { tag: '{horario}', desc: 'Horário (HH:MM às HH:MM)' },
  { tag: '{total}',   desc: 'Valor total (ex: 80,00)' },
]

// ── Editor de uma mensagem ──────────────────────────────────────────
function MessageBlock({
  title, description, value, onChange,
}: {
  title: string
  description: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="border border-gray-100 dark:border-gray-800 rounded-xl p-4 space-y-3">
      <div>
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</p>
        <p className="text-xs text-gray-400 dark:text-gray-500">{description}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ALL_VARS.map(({ tag, desc }) => (
          <button key={tag} onClick={() => onChange(value + tag)} title={desc}
            className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs rounded-md font-mono hover:bg-blue-200 dark:hover:bg-blue-900/50 transition-colors">
            {tag}
          </button>
        ))}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={9}
        className="w-full px-4 py-3 text-sm font-mono border border-gray-200 dark:border-gray-700 rounded-xl bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-orange-400 dark:focus:ring-orange-600 resize-none leading-relaxed"
      />
    </div>
  )
}

export function IntegrationsTab() {
  const [info, setInfo] = useState<WhatsAppInfo>({ status: 'disconnected', qr: null })
  const [loadingConn, setLoadingConn] = useState(false)

  const [method, setMethod] = useState<ConnectionMethod>('qr')
  const [cloudStatus, setCloudStatus] = useState<WhatsAppCloudStatus | null>(null)
  const [wabaId, setWabaId] = useState('')
  const [phoneNumberId, setPhoneNumberId] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [savingDeveloper, setSavingDeveloper] = useState(false)
  const [connectingCoexistence, setConnectingCoexistence] = useState(false)
  const [disconnectingCloud, setDisconnectingCloud] = useState(false)

  const [config, setConfig] = useState<WhatsAppConfig>({ confirmation: '', reminder: '', owner: '', ownerNumber: '' })
  const [savedConfig, setSavedConfig] = useState<WhatsAppConfig>({ confirmation: '', reminder: '', owner: '', ownerNumber: '' })
  const [savingConfig, setSavingConfig] = useState(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  async function refresh() {
    try { setInfo(await getWhatsAppStatus()) } catch { /* ignore */ }
  }
  function startPolling() { stopPolling(); pollRef.current = setInterval(refresh, 3000) }
  function stopPolling() { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null } }

  async function refreshCloud() {
    try {
      const s = await getWhatsAppCloudStatus()
      setCloudStatus(s)
      if (s.connected && s.method) setMethod(s.method === 'DEVELOPER' ? 'developer' : 'coexistence')
    } catch { /* ignore */ }
  }

  useEffect(() => {
    refresh()
    refreshCloud()
    getWhatsAppConfig().then((c) => { setConfig(c); setSavedConfig(c) }).catch(() => {})
    return () => stopPolling()
  }, [])

  async function handleSaveDeveloper() {
    if (!wabaId.trim() || !phoneNumberId.trim() || !accessToken.trim()) {
      toast.error('Preencha WABA ID, Phone Number ID e Access Token')
      return
    }
    setSavingDeveloper(true)
    try {
      const s = await saveWhatsAppCloudDeveloper({ wabaId: wabaId.trim(), phoneNumberId: phoneNumberId.trim(), accessToken: accessToken.trim() })
      setCloudStatus(s)
      setAccessToken('')
      toast.success('WhatsApp oficial conectado!')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao conectar — confira as credenciais')
    } finally {
      setSavingDeveloper(false)
    }
  }

  async function handleConnectCoexistence() {
    setConnectingCoexistence(true)
    try {
      const { appId, configId } = await getEmbeddedSignupParams()
      await loadFacebookSdk(appId)

      // Durante o popup, a Meta manda o phone_number_id/waba_id escolhidos
      // via postMessage — o retorno do FB.login só traz o `code`.
      let captured: { phoneNumberId?: string; wabaId?: string } = {}
      function onMessage(event: MessageEvent) {
        if (!/facebook\.com$/.test(new URL(event.origin).hostname)) return
        try {
          const data = JSON.parse(typeof event.data === 'string' ? event.data : '{}')
          if (data.type === 'WA_EMBEDDED_SIGNUP' && data.event === 'FINISH') {
            captured = { phoneNumberId: data.data?.phone_number_id, wabaId: data.data?.waba_id }
          }
        } catch { /* mensagem de outra origem — ignora */ }
      }
      window.addEventListener('message', onMessage)

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const FB = (window as any).FB
      FB.login(
        async (response: { authResponse?: { code?: string } }) => {
          window.removeEventListener('message', onMessage)
          const code = response.authResponse?.code
          if (!code || !captured.phoneNumberId || !captured.wabaId) {
            toast.error('Conexão cancelada ou incompleta')
            setConnectingCoexistence(false)
            return
          }
          try {
            const s = await submitEmbeddedSignupCode({ code, wabaId: captured.wabaId, phoneNumberId: captured.phoneNumberId })
            setCloudStatus(s)
            toast.success('WhatsApp conectado via Coexistência!')
          } catch (err) {
            toast.error(errMsg(err) ?? 'Erro ao concluir a conexão')
          } finally {
            setConnectingCoexistence(false)
          }
        },
        { config_id: configId, response_type: 'code', override_default_response_type: true, extras: { setup: {}, featureType: '', sessionInfoVersion: '3' } },
      )
    } catch (err) {
      toast.error(errMsg(err) ?? 'Coexistência ainda não configurada pela MK')
      setConnectingCoexistence(false)
    }
  }

  async function handleDisconnectCloud() {
    setDisconnectingCloud(true)
    try {
      await disconnectWhatsAppCloud()
      await refreshCloud()
      toast.success('Desconectado')
    } catch { toast.error('Erro ao desconectar') }
    finally { setDisconnectingCloud(false) }
  }

  useEffect(() => {
    if (info.status === 'connecting') startPolling()
    else stopPolling()
  }, [info.status])

  async function handleConnect() {
    setLoadingConn(true)
    try {
      await connectWhatsApp(); await refresh(); startPolling()
      toast.success('Escaneie o QR Code com o WhatsApp')
    } catch { toast.error('Erro ao iniciar conexão') }
    finally { setLoadingConn(false) }
  }

  async function handleDisconnect() {
    setLoadingConn(true)
    try {
      await disconnectWhatsApp(); setInfo({ status: 'disconnected', qr: null })
      toast.success('WhatsApp desconectado')
    } catch { toast.error('Erro ao desconectar') }
    finally { setLoadingConn(false) }
  }

  async function handleSaveConfig() {
    setSavingConfig(true)
    try {
      const saved = await saveWhatsAppConfig(config)
      setSavedConfig(saved); setConfig(saved)
      toast.success('Mensagens salvas!')
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      toast.error((fieldErrors && Object.values(fieldErrors)[0]) ?? errMsg(err) ?? 'Erro ao salvar')
    }
    finally { setSavingConfig(false) }
  }

  const cfg = STATUS_CONFIG[info.status]
  const StatusIcon = cfg.icon
  const isDirty = JSON.stringify(config) !== JSON.stringify(savedConfig)

  return (
    <div className="space-y-6 max-w-2xl">

      {/* ── Conexão WhatsApp ── */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-green-500 rounded-xl flex items-center justify-center">
              <MessageCircle size={18} className="text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">WhatsApp</p>
              <p className="text-xs text-gray-400 dark:text-gray-500">Notificações automáticas de agendamento</p>
            </div>
          </div>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${cfg.color}`}>
            <StatusIcon size={12} className={info.status === 'connecting' ? 'animate-spin' : ''} />
            {cfg.label}
          </span>
        </div>

        <div className="px-6 pt-4 flex flex-wrap gap-2 border-b border-gray-100 dark:border-gray-800 pb-4">
          {METHOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setMethod(opt.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                method === opt.value
                  ? 'border-orange-500 bg-orange-500 text-white'
                  : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-orange-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="px-6 py-5 space-y-5">
          {method !== 'qr' && cloudStatus?.connected && (
            <div className="flex items-start gap-3 p-4 bg-green-50 dark:bg-green-900/10 border border-green-200 dark:border-green-800 rounded-xl">
              <CheckCircle2 size={18} className="text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-green-800 dark:text-green-300">
                  Conectado ({cloudStatus.method === 'DEVELOPER' ? 'Developer' : 'Coexistência'})
                </p>
                {cloudStatus.displayPhone && (
                  <p className="text-xs text-green-600 dark:text-green-500 mt-0.5">{cloudStatus.displayPhone}</p>
                )}
              </div>
              <button onClick={handleDisconnectCloud} disabled={disconnectingCloud}
                className="text-xs font-semibold text-red-500 hover:text-red-600 disabled:opacity-50 shrink-0">
                Desconectar
              </button>
            </div>
          )}

          {method === 'developer' && !cloudStatus?.connected && (
            <div className="space-y-3">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Cole as credenciais do seu próprio App/token no Meta Business Manager (WhatsApp Business Platform).
              </p>
              {cloudStatus?.status === 'ERROR' && cloudStatus.lastError && (
                <p className="text-xs text-red-500">{cloudStatus.lastError}</p>
              )}
              <input value={wabaId} onChange={(e) => setWabaId(e.target.value)} placeholder="WABA ID"
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" />
              <input value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} placeholder="Phone Number ID"
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" />
              <input value={accessToken} onChange={(e) => setAccessToken(e.target.value)} placeholder="Access Token (permanente)" type="password"
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none" />
              <button onClick={handleSaveDeveloper} disabled={savingDeveloper}
                className="flex items-center gap-2 px-4 py-2 bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors">
                {savingDeveloper ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                Salvar e testar conexão
              </button>
            </div>
          )}

          {method === 'coexistence' && !cloudStatus?.connected && (
            <div className="space-y-3">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Mantém o WhatsApp Business App funcionando no celular ao mesmo tempo que a API. Você escolhe o número na janela que abrir.
              </p>
              <button onClick={handleConnectCoexistence} disabled={connectingCoexistence}
                className="flex items-center gap-2 px-4 py-2 bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors">
                {connectingCoexistence ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}
                Conectar com WhatsApp Business
              </button>
            </div>
          )}

          {method === 'qr' && info.status === 'connected' && (
            <div className="flex items-start gap-3 p-4 bg-green-50 dark:bg-green-900/10 border border-green-200 dark:border-green-800 rounded-xl">
              <CheckCircle2 size={18} className="text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-green-800 dark:text-green-300">WhatsApp conectado!</p>
                <p className="text-xs text-green-600 dark:text-green-500 mt-0.5">Clientes recebem confirmação da reserva e pedido de confirmação de presença automaticamente.</p>
              </div>
            </div>
          )}

          {method === 'qr' && info.status === 'connecting' && (
            <div className="flex flex-col items-center gap-4 py-2">
              {info.qr ? (
                <>
                  <p className="text-sm text-gray-600 dark:text-gray-400 text-center">
                    Abra o WhatsApp → <strong>Dispositivos conectados</strong> → <strong>Conectar dispositivo</strong> → escaneie:
                  </p>
                  <div className="p-3 bg-white rounded-xl border border-gray-200 shadow-sm">
                    <img src={info.qr} alt="QR Code WhatsApp" className="w-52 h-52" />
                  </div>
                  <p className="text-xs text-gray-400">O QR Code expira em ~60s. Atualizando automaticamente...</p>
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 py-6">
                  <Loader2 size={32} className="animate-spin text-orange-500" />
                  <p className="text-sm text-gray-500 dark:text-gray-400">Gerando QR Code...</p>
                </div>
              )}
            </div>
          )}

          {method === 'qr' && info.status === 'disconnected' && (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Conecte o WhatsApp da arena para enviar confirmações e lembretes automáticos.
            </p>
          )}

          {method === 'qr' && (
            <div className="flex items-center gap-3">
              {info.status !== 'connected' ? (
                <button onClick={handleConnect} disabled={loadingConn || info.status === 'connecting'}
                  className="flex items-center gap-2 px-4 py-2 bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors">
                  {loadingConn ? <Loader2 size={14} className="animate-spin" /> : <MessageCircle size={14} />}
                  {info.status === 'connecting' ? 'Aguardando QR Code...' : 'Conectar WhatsApp'}
                </button>
              ) : (
                <button onClick={handleDisconnect} disabled={loadingConn}
                  className="flex items-center gap-2 px-4 py-2 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors">
                  {loadingConn ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                  Desconectar
                </button>
              )}
              <button onClick={refresh} title="Atualizar status"
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors">
                <RefreshCw size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Mensagens automáticas ── */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Mensagens automáticas</p>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">Personalize os textos enviados pelo WhatsApp</p>
        </div>

        <div className="px-6 py-5 space-y-5">
          {/* Variáveis */}
          <div className="flex items-start gap-2 p-3 bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800 rounded-xl">
            <Info size={14} className="text-blue-500 shrink-0 mt-0.5" />
            <p className="text-xs text-blue-700 dark:text-blue-400">
              Clique numa variável para inseri-la. Ela é trocada automaticamente pelos dados reais do agendamento.
            </p>
          </div>

          <MessageBlock
            title="Confirmação para o cliente"
            description="Enviada ao cliente assim que a reserva é confirmada."
            value={config.confirmation}
            onChange={(v) => setConfig((c) => ({ ...c, confirmation: v }))}
          />

          <MessageBlock
            title="Confirmação de presença (1h antes)"
            description="Enviada ~1h antes do horário. Um link é adicionado automaticamente: se o cliente confirmar, o agendamento é mantido; se disser que não vai, ele é marcado como 'não compareceu' e o horário é liberado."
            value={config.reminder}
            onChange={(v) => setConfig((c) => ({ ...c, reminder: v }))}
          />

          <MessageBlock
            title="Aviso de novo agendamento (para o dono)"
            description="Enviado para o número abaixo sempre que alguém agenda pelo link público."
            value={config.owner}
            onChange={(v) => setConfig((c) => ({ ...c, owner: v }))}
          />

          {/* Número do dono */}
          <div className="border border-gray-100 dark:border-gray-800 rounded-xl p-4 space-y-2">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Número do dono (WhatsApp)</label>
            <div className="relative">
              <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                inputMode="tel"
                placeholder="(11) 99999-9999"
                value={config.ownerNumber}
                onChange={(e) => setConfig((c) => ({ ...c, ownerNumber: formatPhone(e.target.value) }))}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
              />
            </div>
            <p className="text-xs text-gray-400 dark:text-gray-500">Deixe em branco para não receber o aviso de novo agendamento.</p>
          </div>

          {/* Salvar */}
          <div className="flex items-center justify-end gap-3">
            {isDirty && <span className="text-xs text-orange-500">Alterações não salvas</span>}
            <button onClick={handleSaveConfig} disabled={savingConfig || !isDirty}
              className="flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors">
              {savingConfig ? <Loader2 size={14} className="animate-spin" /> : null}
              Salvar mensagens
            </button>
          </div>
        </div>
      </div>

    </div>
  )
}
