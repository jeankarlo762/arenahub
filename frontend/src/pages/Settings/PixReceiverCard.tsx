import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { QrCode, ShieldCheck } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import * as settingsApi from '../../api/settings.api'
import type { PixConfig, PixKeyType, PixMode } from '../../api/settings.api'
import { errMsg } from '../../utils/apiError'
import { formatCPF, formatCNPJ, formatPhone } from '../../utils/format'

const KEY_TYPES: { value: PixKeyType; label: string; placeholder: string }[] = [
  { value: 'PHONE', label: 'Celular', placeholder: '(48) 99999-9999' },
  { value: 'CPF', label: 'CPF', placeholder: '000.000.000-00' },
  { value: 'CNPJ', label: 'CNPJ', placeholder: '00.000.000/0000-00' },
  { value: 'EMAIL', label: 'E-mail', placeholder: 'financeiro@suaarena.com.br' },
  { value: 'EVP', label: 'Chave aleatória', placeholder: '123e4567-e89b-12d3-a456-426614174000' },
]

// Máscara do campo da chave conforme o tipo (CPF, CNPJ e celular formatados; e-mail e aleatória como digitados).
function maskKey(type: PixKeyType, value: string): string {
  if (type === 'CPF') return formatCPF(value)
  if (type === 'CNPJ') return formatCNPJ(value)
  if (type === 'PHONE') return formatPhone(value)
  return value
}

interface FormState {
  mode: PixMode
  keyType: PixKeyType
  key: string
  receiverName: string
  city: string
  depositPercent: number
  /** API key do Asaas digitada agora (vazia = manter a conta já conectada). */
  apiKey: string
  sandbox: boolean
}

const EMPTY: FormState = {
  mode: 'ASAAS', keyType: 'PHONE', key: '', receiverName: '', city: '', depositPercent: 100, apiKey: '', sandbox: false,
}

function toForm(config: PixConfig): FormState {
  const keyType = (config.keyType || 'PHONE') as PixKeyType
  return {
    mode: config.mode,
    keyType,
    key: maskKey(keyType, config.key),
    receiverName: config.receiverName,
    city: config.city,
    depositPercent: config.depositPercent,
    apiKey: '',
    sandbox: config.asaas?.sandbox ?? false,
  }
}

const MODES: { value: PixMode; title: string; text: string }[] = [
  {
    value: 'ASAAS',
    title: 'Automático (Asaas)',
    text: 'O ArenaHub confere o pagamento e só confirma a reserva quando o Pix cai na sua conta Asaas. O Asaas cobra a taxa dele por Pix recebido.',
  },
  {
    value: 'STATIC',
    title: 'Manual (chave Pix)',
    text: 'Sem taxa, mas o sistema não tem como saber se o Pix caiu: o cliente só informa que pagou e você confere cada reserva no extrato.',
  },
]

// Como a arena recebe as reservas do link público. Com a opção "Realizar pagamentos pelo link público"
// ligada (Configurações → Geral → Link público), o cliente paga o sinal no Pix para reservar:
// - Automático: cobrança na conta Asaas do dono; a reserva só nasce quando o Asaas confirma o Pix.
// - Manual: Pix copia e cola na chave do dono, sem taxa; o cliente informa que pagou.
export function PixReceiverCard() {
  const [form, setForm] = useState<FormState>(EMPTY)
  const [saved, setSaved] = useState<PixConfig | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    settingsApi.getPixConfig()
      .then((config) => {
        setSaved(config)
        setForm(config ? toForm(config) : EMPTY)
      })
      .catch(() => toast.error('Erro ao carregar a configuração do Pix'))
  }, [])

  function update<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const keyType = KEY_TYPES.find((t) => t.value === form.keyType) ?? KEY_TYPES[0]
  const percentOk = Number.isInteger(form.depositPercent) && form.depositPercent >= 1 && form.depositPercent <= 100
  const connected = saved?.asaas?.connected === true
  // Trocar entre produção e sandbox é outra conta: pede a API key de novo.
  const sameAsaasAccount = connected && saved?.asaas?.sandbox === form.sandbox
  const complete = form.mode === 'ASAAS'
    ? percentOk && (form.apiKey.trim().length > 0 || sameAsaasAccount)
    : Boolean(form.key.trim()) && form.receiverName.trim().length >= 2 && form.city.trim().length >= 2 && percentOk
  const savedForm = saved ? toForm(saved) : null
  const changed = !savedForm || form.apiKey.trim().length > 0 ||
    (['mode', 'keyType', 'key', 'receiverName', 'city', 'depositPercent', 'sandbox'] as (keyof FormState)[]).some((k) => form[k] !== savedForm[k])

  async function save() {
    setSaving(true)
    try {
      const config = await settingsApi.savePixConfig(form.mode === 'ASAAS'
        ? {
            mode: 'ASAAS',
            sandbox: form.sandbox,
            depositPercent: form.depositPercent,
            ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
          }
        : {
            mode: 'STATIC',
            keyType: form.keyType,
            key: form.key.trim(),
            receiverName: form.receiverName.trim(),
            city: form.city.trim(),
            depositPercent: form.depositPercent,
          })
      setSaved(config)
      setForm(toForm(config))
      toast.success(config.mode === 'ASAAS' ? 'Conta Asaas conectada' : 'Chave Pix salva')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar o Pix')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    setSaving(true)
    try {
      await settingsApi.deletePixConfig()
      setSaved(null)
      setForm(EMPTY)
      toast.success('Pix removido')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover o Pix')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden max-w-lg">
      <div className="px-5 py-3 border-b border-border flex items-center gap-2">
        <QrCode size={15} className="text-tone-green-fg" />
        <p className="text-sm font-semibold tracking-tight text-fg-muted">Pix para receber as reservas</p>
      </div>
      <div className="px-5 py-4 flex flex-col gap-3">
        <p className="text-xs text-fg-muted">
          Quando o cliente reserva pelo link público, ele paga no Pix e o dinheiro cai direto na sua conta. Para cobrar,
          ligue “Realizar pagamentos pelo link público” em Configurações → Geral → Link público.
        </p>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-fg-muted mb-1">Como confirmar o pagamento</legend>
          {MODES.map((m) => (
            <label
              key={m.value}
              className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 cursor-pointer ${form.mode === m.value ? 'border-primary-500 bg-surface-hover' : 'border-border'}`}
            >
              <input
                type="radio"
                name="pix-mode"
                value={m.value}
                checked={form.mode === m.value}
                onChange={() => update('mode', m.value)}
                className="mt-1"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-fg">
                  {m.title}
                  {m.value === 'ASAAS' && <span className="ml-2 text-xs font-medium text-tone-green-fg">recomendado</span>}
                </span>
                <span className="text-xs text-fg-muted">{m.text}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {form.mode === 'ASAAS' ? (
          <div className="flex flex-col gap-3">
            {connected && (
              <p className="text-sm flex items-center gap-2 text-fg">
                <ShieldCheck size={16} className="text-tone-green-fg shrink-0" />
                <span>
                  Conta conectada{saved?.asaas?.accountName ? `: ${saved.asaas.accountName}` : ''}
                  {saved?.asaas?.sandbox ? ' (sandbox)' : ''}
                </span>
              </p>
            )}
            <Input
              label="API key do Asaas"
              type="password"
              autoComplete="off"
              value={form.apiKey}
              placeholder={sameAsaasAccount ? 'Deixe em branco para manter a conta conectada' : '$aact_...'}
              onChange={(e) => update('apiKey', e.target.value)}
            />
            <label className="flex items-center gap-2 text-sm text-fg-muted">
              <input type="checkbox" checked={form.sandbox} onChange={(e) => update('sandbox', e.target.checked)} />
              Conta de teste (sandbox do Asaas)
            </label>
            <p className="text-xs text-fg-muted">
              Gere a chave de API no painel do Asaas (menu Integrações). A conta precisa ter uma chave Pix cadastrada.
              Ao salvar, o ArenaHub cadastra sozinho o aviso de pagamento (webhook) na sua conta. A chave fica guardada
              criptografada e não aparece de novo aqui.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="pix-key-type" className="text-sm font-medium text-fg-muted">Tipo de chave</label>
              <select
                id="pix-key-type"
                value={form.keyType}
                onChange={(e) => {
                  const type = e.target.value as PixKeyType
                  setForm((prev) => ({ ...prev, keyType: type, key: maskKey(type, prev.key) }))
                }}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-base text-fg focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500/30"
              >
                {KEY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <Input
              label="Chave Pix"
              value={form.key}
              placeholder={keyType.placeholder}
              inputMode={form.keyType === 'CPF' || form.keyType === 'CNPJ' || form.keyType === 'PHONE' ? 'numeric' : undefined}
              onChange={(e) => update('key', maskKey(form.keyType, e.target.value))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px] gap-3">
              <Input
                label="Nome de quem recebe"
                value={form.receiverName}
                maxLength={25}
                placeholder="Ex.: Arena do João"
                onChange={(e) => update('receiverName', e.target.value)}
              />
              <Input
                label="Cidade"
                value={form.city}
                maxLength={15}
                placeholder="Ex.: Tubarão"
                onChange={(e) => update('city', e.target.value)}
              />
            </div>
            <p className="text-xs text-fg-muted">
              Use o mesmo nome e a mesma cidade da conta da chave. O código Pix aceita até 25 letras no nome e 15 na cidade.
            </p>
          </div>
        )}

        <div className="border-t border-border pt-3 flex flex-col gap-3">
          <p className="text-sm font-semibold text-fg">Cobrança na reserva</p>
          <div className="flex items-end gap-3">
            <div className="w-32">
              <Input
                label="Pagar na hora"
                type="number"
                min={1}
                max={100}
                step={1}
                inputMode="numeric"
                value={Number.isFinite(form.depositPercent) ? form.depositPercent : ''}
                onChange={(e) => update('depositPercent', Math.round(Number(e.target.value)))}
                error={percentOk ? undefined : 'De 1 a 100'}
              />
            </div>
            <p className="text-sm text-fg-muted pb-2">% do valor da reserva</p>
          </div>
          <p className="text-xs text-fg-muted">
            Ex.: 30 cobra 30% no Pix para reservar e o restante fica para o local. 100 cobra o valor total.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Button onClick={save} loading={saving} disabled={!complete || !changed}>
            {form.mode === 'ASAAS' && form.apiKey.trim() ? 'Conectar e salvar' : 'Salvar'}
          </Button>
          {saved && (
            <Button variant="ghost" onClick={remove} disabled={saving}>
              Remover Pix
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
