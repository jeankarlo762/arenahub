import { useState, useEffect } from 'react'
import { Layout } from '../../components/layout/Layout'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Spinner } from '../../components/ui/Spinner'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Copy, Check, Link, RefreshCw, ExternalLink, AlertTriangle } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../api/axios'

async function getBookingSlug(): Promise<{ slug: string | null }> {
  const res = await api.get('/settings/booking-slug')
  return res.data
}

async function setBookingSlug(slug?: string): Promise<{ slug: string }> {
  const res = await api.put('/settings/booking-slug', { slug })
  return res.data
}

export default function AutoBookingPage() {
  const [slug, setSlug] = useState<string | null>(null)
  const [slugInput, setSlugInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [confirmGenerateOpen, setConfirmGenerateOpen] = useState(false)
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false)

  const publicUrl = slug ? `${window.location.origin}/agendamento/${slug}` : null

  useEffect(() => {
    getBookingSlug()
      .then(({ slug }) => {
        setSlug(slug)
        setSlugInput(slug ?? '')
      })
      .catch(() => toast.error('Erro ao carregar configurações'))
      .finally(() => setLoading(false))
  }, [])

  function handleGenerateClick() {
    if (slug) {
      setConfirmGenerateOpen(true)
      return
    }
    doGenerate()
  }

  async function doGenerate() {
    setConfirmGenerateOpen(false)
    setSaving(true)
    try {
      const { slug: newSlug } = await setBookingSlug()
      setSlug(newSlug)
      setSlugInput(newSlug)
      toast.success('Link gerado com sucesso')
    } catch {
      toast.error('Erro ao gerar link')
    } finally {
      setSaving(false)
    }
  }

  function handleSaveClick() {
    const trimmed = slugInput.trim()
    if (!trimmed || trimmed.length < 3) {
      toast.error('O slug deve ter pelo menos 3 caracteres')
      return
    }
    if (!/^[a-z0-9-]+$/.test(trimmed)) {
      toast.error('Apenas letras minúsculas, números e hífen')
      return
    }
    if (slug && trimmed !== slug) {
      setConfirmSaveOpen(true)
      return
    }
    doSave(trimmed)
  }

  async function doSave(trimmed: string) {
    setConfirmSaveOpen(false)
    setSaving(true)
    try {
      const { slug: newSlug } = await setBookingSlug(trimmed)
      setSlug(newSlug)
      setSlugInput(newSlug)
      toast.success('Link salvo')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message
      toast.error(msg ?? 'Erro ao salvar')
    } finally {
      setSaving(false)
    }
  }

  async function handleCopy() {
    if (!publicUrl) return
    await navigator.clipboard.writeText(publicUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (loading) {
    return (
      <Layout title="Link de reserva" subtitle="Agendamento automático pelo cliente">
        <div className="flex justify-center py-16"><Spinner size="lg" className="text-link" /></div>
      </Layout>
    )
  }

  const slugValid = /^[a-z0-9-]{3,}$/.test(slugInput.trim())
  const slugChanged = !!slug && slugInput.trim() !== slug

  return (
    <Layout title="Link de reserva" subtitle="Agendamento automático pelo cliente">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 max-w-5xl">
        <div className="flex flex-col gap-5 min-w-0">
          {/* Link display */}
          {slug && publicUrl ? (
            <Card>
              <h2 className="text-base font-semibold text-fg mb-3">Link para clientes</h2>
              <div className="flex items-center gap-2 p-3 bg-surface-hover rounded-[10px] border border-border">
                <p className="flex-1 min-w-0 text-sm text-fg font-mono truncate">{publicUrl}</p>
                <Button variant="secondary" size="sm" onClick={handleCopy} title="Copiar link">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copiado' : 'Copiar'}
                </Button>
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 h-8 px-3 rounded-lg text-sm font-semibold bg-surface text-fg border border-border hover:bg-surface-hover transition-colors shrink-0"
                  title="Abrir link"
                >
                  <ExternalLink size={14} /> Abrir
                </a>
              </div>
            </Card>
          ) : (
            <Card>
              <div className="flex items-start gap-3">
                <Link size={20} className="text-link mt-0.5 shrink-0" />
                <div>
                  <h2 className="text-base font-semibold text-fg mb-1">Como funciona</h2>
                  <p className="text-sm text-fg-muted">
                    Gere um link personalizado e compartilhe com seus clientes. Eles poderão ver as quadras disponíveis,
                    escolher data e horário e fazer um agendamento sem precisar entrar em contato.
                  </p>
                </div>
              </div>
            </Card>
          )}

          {/* Slug config */}
          <Card>
            <h2 className="text-base font-semibold text-fg mb-4">Configurar link</h2>
            <div className="flex flex-col gap-4">
              <div>
                <Input
                  label="Slug personalizado"
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="ex: minha-arena"
                />
                <p className={`text-xs mt-1 ${slugInput && !slugValid ? 'text-tone-red-fg' : 'text-fg-muted'}`}>
                  Apenas letras minúsculas, números e hífen (mínimo 3 caracteres)
                </p>
              </div>

              {slugChanged && (
                <div className="flex items-start gap-2 rounded-[10px] bg-tone-amber-bg text-tone-amber-fg px-3 py-2.5 text-xs">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>Ao trocar o slug, QR codes e links antigos deixam de funcionar.</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button onClick={handleSaveClick} loading={saving} disabled={!slugInput.trim()}>
                  Salvar slug
                </Button>
                <Button variant="secondary" onClick={handleGenerateClick} loading={saving}>
                  <RefreshCw size={14} />
                  Gerar automaticamente
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <Card className="self-start">
          <h2 className="text-base font-semibold text-fg mb-3">O cliente poderá</h2>
          <ul className="flex flex-col gap-2.5 text-sm text-fg-muted">
            {[
              'Ver todas as quadras ativas da sua arena',
              'Escolher a data e horário desejado',
              'Verificar a disponibilidade em tempo real',
              'Confirmar o agendamento com nome e telefone',
            ].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <Check size={14} className="text-tone-green-fg shrink-0 mt-0.5" />
                {t}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmGenerateOpen}
        onClose={() => setConfirmGenerateOpen(false)}
        onConfirm={doGenerate}
        loading={saving}
        title="Gerar novo link"
        message="Isso vai substituir o link público atual por um novo. Qualquer QR code, mensagem ou publicação com o link antigo deixará de funcionar. Deseja continuar?"
        confirmLabel="Gerar novo link"
      />

      <ConfirmDialog
        open={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        onConfirm={() => doSave(slugInput.trim())}
        loading={saving}
        title="Alterar link"
        message="Isso vai substituir o link público atual por um novo. Qualquer QR code, mensagem ou publicação com o link antigo deixará de funcionar. Deseja continuar?"
        confirmLabel="Salvar novo link"
      />
    </Layout>
  )
}