import { useCallback, useEffect, useRef, useState } from 'react'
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
import { useLiveRefresh } from '../../hooks/useLiveRefresh'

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
  connected:    { label: 'Conectado',     color: 'bg-tone-green-bg text-tone-green-fg', icon: CheckCircle2 },
  connecting:   { label: 'Aguardando QR', color: 'bg-tone-amber-bg text-tone-amber-fg', icon: Loader2 },
  disconnected: { label: 'Desconectado',  color: 'bg-tone-gray-bg text-tone-gray-fg',   icon: XCircle },
}

// Depois de clicar em "Conectar", a tela consulta o status bem rápido por até
// 3 minutos — tempo de sobra pra pegar o celular e escanear o QR.
const FAST_POLL_WINDOW_MS = 3 * 60_000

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
  const [statusLoaded, setStatusLoaded] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingConn, setLoadingConn] = useState(false)
  const [fastPollUntil, setFastPollUntil] = useState(0)
  const [justConnected, setJustConnected] = useState(false)
  // Status anterior, pra detectar a virada "conectando → conectado" e avisar na hora.
  const prevStatusRef = useRef<WhatsAppInfo['status'] | null>(null)
  // Já mostrou um QR nesta tentativa? Se o QR some e ainda não conectou, é
  // porque foi lido e o WhatsApp está terminando o pareamento.
  const sawQrRef = useRef(false)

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

  const refresh = useCallback(async () => {
    try {
      const next = await getWhatsAppStatus()
      if (next.qr) sawQrRef.current = true
      const prev = prevStatusRef.current
      if (prev && prev !== 'connected' && next.status === 'connected') {
        toast.success('WhatsApp conectado!')
        setJustConnected(true)
        window.setTimeout(() => setJustConnected(false), 2400)
        setFastPollUntil(0)
      }
      if (next.status !== 'connecting') sawQrRef.current = false
      prevStatusRef.current = next.status
      setInfo(next)
    } catch { /* mantém o último status na tela */ }
    finally { setStatusLoaded(true) }
  }, [])

  // Atualiza sozinho: rápido (1,5s) enquanto está conectando ou logo depois de
  // clicar em "Conectar"; devagar (15s) no resto do tempo — assim a tela também
  // percebe se o WhatsApp cair ou for desconectado pelo celular.
  const fastPoll = info.status === 'connecting' || Date.now() < fastPollUntil
  useLiveRefresh(refresh, { interval: fastPoll ? 1500 : 15_000 })

  async function handleManualRefresh() {
    setRefreshing(true)
    await refresh()
    setRefreshing(false)
  }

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
  }, [refresh])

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

  async function handleConnect() {
    // Mostra "gerando QR" na hora, sem esperar a resposta do servidor.
    setLoadingConn(true)
    sawQrRef.current = false
    prevStatusRef.current = 'connecting'
    setInfo({ status: 'connecting', qr: null })
    setFastPollUntil(Date.now() + FAST_POLL_WINDOW_MS)
    try {
      await connectWhatsApp()
      await refresh()
    } catch {
      toast.error('Não foi possível iniciar a conexão. Tente de novo.')
      await refresh()
    } finally { setLoadingConn(false) }
  }

  async function handleDisconnect() {
    setLoadingConn(true)
    try {
      await disconnectWhatsApp()
      prevStatusRef.current = 'disconnected'
      setInfo({ status: 'disconnected', qr: null })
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
  // QR já foi lido e o WhatsApp está terminando o pareamento.
  const pairing = info.status === 'connecting' && !info.qr && (sawQrRef.current || !!info.restoring)
  const statusLabel = !statusLoaded ? 'Verificando…' : pairing ? 'Conectando…' : cfg.label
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
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold italic transition-colors duration-300 ${cfg.color}`}>
            {statusLoaded
              ? <StatusIcon size={12} className={info.status === 'connecting' ? 'animate-spin' : ''} />
              : <Loader2 size={12} className="animate-spin" />}
            {statusLabel}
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

          {method === 'qr' && !statusLoaded && (
            <div className="space-y-2" aria-busy="true">
              <div className="skeleton h-4 w-3/4" />
              <div className="skeleton h-4 w-1/2" />
            </div>
          )}

          {method === 'qr' && statusLoaded && info.status === 'connected' && (
            <div className="anim-pop flex items-start gap-3 p-4 bg-tone-green-bg/60 border border-tone-green-solid/30 rounded-xl">
              <span className={`relative grid place-items-center w-8 h-8 rounded-full bg-tone-green-solid text-white shrink-0 ${justConnected ? 'anim-success-ring' : ''}`}>
                <CheckCircle2 size={18} />
              </span>
              <div>
                <p className="text-sm font-semibold text-tone-green-fg">WhatsApp conectado!</p>
                <p className="text-xs text-tone-green-fg/80 mt-0.5">Clientes recebem confirmação da reserva e pedido de confirmação de presença automaticamente.</p>
              </div>
            </div>
          )}

          {method === 'qr' && statusLoaded && info.status === 'connecting' && (
            <div className="flex flex-col items-center gap-4 py-2" aria-live="polite">
              {info.qr ? (
                <div key="qr" className="anim-fade-up flex flex-col items-center gap-4">
                  <ol className="text-sm text-fg-muted text-center space-y-0.5">
                    <li>1. Abra o WhatsApp no celular da arena</li>
                    <li>2. Toque em <strong className="text-fg">Dispositivos conectados</strong> → <strong className="text-fg">Conectar dispositivo</strong></li>
                    <li>3. Aponte a câmera para o código abaixo</li>
                  </ol>
                  <div className="qr-frame">
                    <img src={info.qr} alt="QR Code para conectar o WhatsApp" className="w-52 h-52 rounded-lg" />
                    <span className="qr-scanline" aria-hidden />
                  </div>
                  <p className="flex items-center gap-2 text-xs text-fg-muted">
                    <span className="live-dot" aria-hidden /> Esperando a leitura — esta tela atualiza sozinha
                  </p>
                </div>
              ) : pairing ? (
                <div key="pairing" className="anim-fade-up flex flex-col items-center gap-3 py-6 text-center">
                  <span className="relative grid place-items-center w-14 h-14 rounded-full bg-tone-green-bg">
                    <Loader2 size={28} className="animate-spin text-tone-green-solid" />
                  </span>
                  <p className="text-sm font-semibold text-fg">
                    {sawQrRef.current ? 'QR Code lido! Conectando ao seu WhatsApp…' : 'Reconectando ao seu WhatsApp…'}
                  </p>
                  <p className="text-xs text-fg-muted">Leva só alguns segundos. Não feche esta tela.</p>
                  <div className="progress-indeterminate w-48" aria-hidden />
                </div>
              ) : (
                <div key="generating" className="anim-fade-up flex flex-col items-center gap-3 py-2">
                  <div className="skeleton w-52 h-52 rounded-xl" />
                  <p className="flex items-center gap-2 text-sm text-fg-muted">
                    <Loader2 size={14} className="animate-spin text-orange-500" /> Gerando QR Code…
                  </p>
                </div>
              )}
            </div>
          )}

          {method === 'qr' && statusLoaded && info.status === 'disconnected' && (
            <p className="text-sm text-fg-muted">
              Conecte o WhatsApp da arena para enviar confirmações e lembretes automáticos.
            </p>
          )}

          {method === 'qr' && (
            <div className="flex items-center gap-3">
              {info.status !== 'connected' ? (
                <button onClick={handleConnect} disabled={!statusLoaded || loadingConn || info.status === 'connecting'}
                  className="btn-press flex items-center gap-2 px-4 py-2 bg-tone-green-solid hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold italic rounded-lg transition">
                  {loadingConn || info.status === 'connecting' ? <Loader2 size={14} className="animate-spin" /> : <MessageCircle size={14} />}
                  {info.status === 'connecting' ? (pairing ? 'Conectando…' : 'Aguardando leitura do QR…') : 'Conectar WhatsApp'}
                </button>
              ) : (
                <button onClick={handleDisconnect} disabled={loadingConn}
                  className="btn-press flex items-center gap-2 px-4 py-2 bg-surface border border-border text-tone-red-fg hover:bg-tone-red-bg disabled:opacity-60 text-sm font-semibold italic rounded-lg transition">
                  {loadingConn ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                  Desconectar
                </button>
              )}
              <button onClick={handleManualRefresh} title="Atualizar status agora" aria-label="Atualizar status agora"
                className="p-2 text-fg-muted hover:text-fg hover:bg-surface-hover rounded-lg transition-colors">
                <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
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
