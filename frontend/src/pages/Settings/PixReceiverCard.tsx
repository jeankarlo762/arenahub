import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { QrCode } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import * as settingsApi from '../../api/settings.api'
import type { PixConfig, PixKeyType } from '../../api/settings.api'
import { errMsg } from '../../utils/apiError'

const KEY_TYPES: { value: PixKeyType; label: string; placeholder: string }[] = [
  { value: 'PHONE', label: 'Celular', placeholder: '(48) 99999-9999' },
  { value: 'CPF', label: 'CPF', placeholder: '000.000.000-00' },
  { value: 'CNPJ', label: 'CNPJ', placeholder: '00.000.000/0000-00' },
  { value: 'EMAIL', label: 'E-mail', placeholder: 'financeiro@suaarena.com.br' },
  { value: 'EVP', label: 'Chave aleatória', placeholder: '123e4567-e89b-12d3-a456-426614174000' },
]

const EMPTY: PixConfig = { keyType: 'PHONE', key: '', receiverName: '', city: '' }

// Chave Pix em que a arena recebe as reservas do link público. Com a opção "Cobrar via Pix no link
// público" ligada (Configurações → Geral → Link público), o cliente recebe o Pix copia e cola e o QR
// Code com o valor da reserva, e o dinheiro cai direto nesta chave, sem taxa.
export function PixReceiverCard() {
  const [form, setForm] = useState<PixConfig>(EMPTY)
  const [saved, setSaved] = useState<PixConfig | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    settingsApi.getPixConfig()
      .then((config) => { setSaved(config); setForm(config ?? EMPTY) })
      .catch(() => toast.error('Erro ao carregar a chave Pix'))
  }, [])

  function update<K extends keyof PixConfig>(field: K, value: PixConfig[K]) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const keyType = KEY_TYPES.find((t) => t.value === form.keyType) ?? KEY_TYPES[0]
  const complete = form.key.trim() && form.receiverName.trim().length >= 2 && form.city.trim().length >= 2
  const changed = !saved || (Object.keys(EMPTY) as (keyof PixConfig)[]).some((k) => form[k] !== saved[k])

  async function save() {
    setSaving(true)
    try {
      const config = await settingsApi.savePixConfig({
        ...form,
        key: form.key.trim(),
        receiverName: form.receiverName.trim(),
        city: form.city.trim(),
      })
      setSaved(config)
      setForm(config)
      toast.success('Chave Pix salva')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar a chave Pix')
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
      toast.success('Chave Pix removida')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover a chave Pix')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden max-w-lg">
      <div className="px-5 py-3 border-b border-border flex items-center gap-2">
        <QrCode size={15} className="text-tone-green-fg" />
        <p className="text-base font-bold italic text-fg-muted">Pix para receber as reservas</p>
      </div>
      <div className="px-5 py-4 flex flex-col gap-3">
        <p className="text-xs text-fg-muted">
          Quando o cliente reserva pelo link público, ele recebe o Pix copia e cola e o QR Code com o valor da reserva.
          O dinheiro cai direto nesta chave, sem taxa. Para mostrar o Pix, ligue “Cobrar via Pix no link público” em
          Configurações → Geral → Link público.
        </p>

        <div className="flex flex-col gap-1">
          <label htmlFor="pix-key-type" className="text-sm font-medium text-fg-muted">Tipo de chave</label>
          <select
            id="pix-key-type"
            value={form.keyType}
            onChange={(e) => update('keyType', e.target.value as PixKeyType)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-base text-fg focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500/30"
          >
            {KEY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <Input
          label="Chave Pix"
          value={form.key}
          placeholder={keyType.placeholder}
          onChange={(e) => update('key', e.target.value)}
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

        <div className="flex items-center gap-3 flex-wrap">
          <Button onClick={save} loading={saving} disabled={!complete || !changed}>
            Salvar
          </Button>
          {saved && (
            <Button variant="ghost" onClick={remove} disabled={saving}>
              Remover chave
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
