import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import QRCode from 'qrcode'
import { QrCode, Trash2, Copy } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import * as settingsApi from '../../api/settings.api'
import type { PixConfig } from '../../api/settings.api'
import { errMsg } from '../../utils/apiError'

const STEPS = [
  'Abra o aplicativo do banco da arena (o mesmo onde você recebe os pagamentos).',
  'Entre em Pix e escolha a opção "Pix Copia e Cola" ou "Receber". Se pedir, selecione a chave que a arena usa.',
  'Deixe o valor em branco. O valor muda conforme cada agendamento.',
  'Toque em "Copiar código". É um texto longo que começa com 000201.',
  'Volte aqui, cole o código no campo abaixo e clique em "Salvar e gerar QR Code".',
]

export function PixSection() {
  const [saved, setSaved] = useState<PixConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [code, setCode] = useState('')
  const [saving, setSaving] = useState(false)
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    settingsApi.getPixConfig()
      .then((c) => { setSaved(c); setCode(c.pixCopyPaste ?? '') })
      .catch(() => toast.error('Erro ao carregar o Pix'))
      .finally(() => setLoading(false))
  }, [])

  // O QR é gerado no navegador a partir do código salvo.
  useEffect(() => {
    if (!saved?.pixCopyPaste) { setQr(null); return }
    let cancelled = false
    QRCode.toDataURL(saved.pixCopyPaste, { width: 260, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => { if (!cancelled) setQr(url) })
      .catch(() => { if (!cancelled) setQr(null) })
    return () => { cancelled = true }
  }, [saved?.pixCopyPaste])

  async function handleSave() {
    setSaving(true)
    try {
      const c = await settingsApi.savePixConfig(code)
      setSaved(c)
      setCode(c.pixCopyPaste ?? '')
      toast.success(c.pixCopyPaste ? 'Pix salvo!' : 'Pix removido')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar o Pix')
    } finally {
      setSaving(false)
    }
  }

  async function handleRemove() {
    setSaving(true)
    try {
      const c = await settingsApi.savePixConfig('')
      setSaved(c)
      setCode('')
      toast.success('Pix removido')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover o Pix')
    } finally {
      setSaving(false)
    }
  }

  async function handleCopy() {
    if (!saved?.pixCopyPaste) return
    try {
      await navigator.clipboard.writeText(saved.pixCopyPaste)
      toast.success('Código copiado')
    } catch {
      toast.error('Não foi possível copiar')
    }
  }

  if (loading) return <div className="flex justify-center py-8"><Spinner size="lg" className="text-link" /></div>

  const dirty = code.trim() !== (saved?.pixCopyPaste ?? '')

  return (
    <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden">
      <div className="flex items-center gap-3 px-4 sm:px-6 py-4 border-b border-border">
        <div className="w-9 h-9 bg-tone-green-solid rounded-xl flex items-center justify-center">
          <QrCode size={18} className="text-white" />
        </div>
        <div>
          <p className="text-base font-bold italic text-fg">Pix da arena</p>
          <p className="text-xs text-fg-muted">O cliente paga direto para a conta da arena</p>
        </div>
      </div>

      <div className="px-4 sm:px-6 py-5 space-y-5">
        <div>
          <p className="text-sm font-semibold text-fg mb-2">Como pegar o código, passo a passo</p>
          <ol className="space-y-2">
            {STEPS.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm text-fg-muted">
                <span className="shrink-0 w-6 h-6 rounded-full bg-primary-soft text-link text-xs font-bold flex items-center justify-center">{i + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-2">
          <label htmlFor="pix-code" className="text-sm font-semibold text-fg">Pix Copia e Cola</label>
          <textarea
            id="pix-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            rows={4}
            spellCheck={false}
            placeholder="00020126…"
            className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-border bg-surface text-fg focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 outline-none resize-y break-all"
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={handleSave} loading={saving} disabled={!dirty}>
              Salvar e gerar QR Code
            </Button>
            {saved?.pixCopyPaste && (
              <Button size="sm" variant="secondary" onClick={handleRemove} disabled={saving}>
                <Trash2 size={14} /> Remover Pix
              </Button>
            )}
          </div>
        </div>

        {saved?.pixCopyPaste && (
          <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start p-4 bg-surface-hover rounded-xl">
            {qr
              ? <img src={qr} alt="QR Code do Pix da arena" className="w-52 h-52 rounded-lg p-1 shrink-0" style={{ background: "#fff" }} />
              : <div className="w-52 h-52 flex items-center justify-center shrink-0"><Spinner size="lg" className="text-link" /></div>}
            <div className="space-y-2 text-sm min-w-0">
              <p className="font-semibold text-fg">Confira se está certo:</p>
              {saved.info?.recipientName && <p className="text-fg-muted">Recebedor: <strong className="text-fg">{saved.info.recipientName}</strong></p>}
              {saved.info?.city && <p className="text-fg-muted">Cidade: <strong className="text-fg">{saved.info.city}</strong></p>}
              {saved.info?.key && <p className="text-fg-muted break-all">Chave: <strong className="text-fg">{saved.info.key}</strong></p>}
              {saved.info?.amount && (
                <p className="text-tone-amber-fg">
                  Este código tem valor fixo (R$ {saved.info.amount}). Gere um sem valor, senão todo cliente pagaria o mesmo.
                </p>
              )}
              <p className="text-xs text-fg-muted">Teste lendo o QR Code com o app de outro banco antes de usar.</p>
              <Button size="sm" variant="secondary" onClick={handleCopy}>
                <Copy size={14} /> Copiar código
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
