import { useRef, useState } from 'react'
import { FileArchive, Upload, Eye, Trash2, Copy, RefreshCw, AlertTriangle } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import * as landingPageApi from '../../api/landingPage.api'
import { cn } from '../../utils/cn'
import { errMsg } from '../../utils/apiError'
import type { ImportSiteResult, LandingMode, LandingPageAdmin } from '../../types/landingPage'

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

const MODE_OPTIONS: { value: LandingMode; label: string }[] = [
  { value: 'IMPORTED', label: 'Site importado' },
  { value: 'BUILDER', label: 'Página do editor' },
]

interface ImportedSiteCardProps {
  page: LandingPageAdmin
  /** Recarrega a landing page depois de qualquer mudança. */
  onChanged: () => void
}

export function ImportedSiteCard({ page, onChanged }: ImportedSiteCardProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [lastImport, setLastImport] = useState<ImportSiteResult | null>(null)

  const site = page.importedSite
  const bookingUrl = page.bookingSlug ? `${window.location.origin}/agendamento/${page.bookingSlug}` : null

  async function handleFile(files: FileList | null) {
    const file = files?.[0]
    if (inputRef.current) inputRef.current.value = ''
    if (!file) return
    if (file.size > landingPageApi.LANDING_SITE_MAX_UPLOAD_BYTES) {
      toast.error('Arquivo muito grande (máximo 10 MB)')
      return
    }
    setUploading(true)
    try {
      const result = await landingPageApi.importLandingSite(file)
      setLastImport(result)
      toast.success(`Site importado: ${result.fileCount} arquivo(s)`)
      onChanged()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao importar o site')
    } finally {
      setUploading(false)
    }
  }

  async function handleMode(mode: LandingMode) {
    if (mode === page.mode) return
    setSwitching(true)
    try {
      await landingPageApi.setLandingMode(mode)
      toast.success(mode === 'IMPORTED' ? 'A página pública agora exibe o site importado' : 'A página pública voltou a exibir a página do editor')
      onChanged()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao trocar o modo')
    } finally {
      setSwitching(false)
    }
  }

  async function handleRemove() {
    setRemoving(true)
    try {
      await landingPageApi.removeImportedLandingSite()
      setLastImport(null)
      setConfirmRemove(false)
      toast.success('Site importado removido')
      onChanged()
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover o site importado')
    } finally {
      setRemoving(false)
    }
  }

  async function handlePreview() {
    // A aba é aberta já no clique (antes do await) para o navegador não bloquear como pop-up.
    const tab = window.open('about:blank', '_blank')
    try {
      const url = await landingPageApi.getImportedSitePreviewUrl()
      if (tab) tab.location.href = url
      else toast.error('O navegador bloqueou a nova aba. Libere pop-ups para este site.')
    } catch (err) {
      tab?.close()
      toast.error(errMsg(err) ?? 'Erro ao abrir a visualização')
    }
  }

  function copyBookingUrl() {
    if (!bookingUrl) return
    navigator.clipboard.writeText(bookingUrl).then(() => toast.success('Link copiado')).catch(() => toast.error('Não foi possível copiar'))
  }

  return (
    <div className="bg-surface border border-border rounded-xl shadow-card p-5 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 bg-primary-500 rounded-lg flex items-center justify-center shrink-0">
          <FileArchive size={18} className="text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-tight text-fg">Importar site pronto</p>
          <p className="text-xs text-fg-muted">
            Use um site feito em outra ferramenta no lugar da página montada aqui no editor.
          </p>
        </div>
      </div>

      <input ref={inputRef} type="file" accept=".zip,.html,.htm,application/zip" className="hidden" onChange={(e) => handleFile(e.target.files)} />

      {site ? (
        <>
          <div className="rounded-xl bg-surface-hover px-3 py-2.5 text-xs text-fg-muted flex flex-col gap-0.5">
            <span className="font-medium text-fg break-all">{site.name ?? site.entry}</span>
            <span>
              {site.fileCount} arquivo(s) · {formatSize(site.totalBytes)}
              {site.importedAt ? ` · importado em ${new Date(site.importedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
            </span>
          </div>

          <div>
            <p className="text-xs font-medium text-fg-muted mb-1.5">O endereço público exibe</p>
            <div className="inline-flex rounded-lg border border-border p-0.5 bg-surface-hover">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={switching}
                  onClick={() => handleMode(opt.value)}
                  className={cn(
                    'px-3 py-1.5 text-xs font-semibold rounded-md transition-colors disabled:opacity-60',
                    page.mode === opt.value
                      ? 'bg-primary-500 text-on-brand shadow-sm'
                      : 'text-fg-muted hover:bg-surface-hover',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {page.mode === 'IMPORTED' ? (
              <p className="text-xs text-fg-muted mt-2">
                O conteúdo do editor abaixo continua salvo, mas não aparece na página. Título, subtítulo e imagem de capa dele
                ainda são usados na prévia do link (WhatsApp, Instagram).
              </p>
            ) : (
              <p className="text-xs text-fg-muted mt-2">O site importado está guardado, mas não aparece na página.</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handlePreview}>
              <Eye size={14} /> Visualizar
            </Button>
            <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()} loading={uploading}>
              <RefreshCw size={14} /> Substituir
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(true)} className="text-tone-red-fg">
              <Trash2 size={14} /> Remover
            </Button>
          </div>
        </>
      ) : (
        <Button variant="secondary" onClick={() => inputRef.current?.click()} loading={uploading} className="self-start">
          <Upload size={15} /> Enviar .zip ou .html
        </Button>
      )}

      {lastImport && lastImport.ignoredCount > 0 && (
        <div className="rounded-xl border border-tone-amber-fg/30 bg-tone-amber-bg px-3 py-2.5 text-xs text-tone-amber-fg">
          <p className="flex items-center gap-1.5 font-medium">
            <AlertTriangle size={13} /> {lastImport.ignoredCount} arquivo(s) não foram importados
          </p>
          <ul className="mt-1 list-disc ml-5 space-y-0.5">
            {lastImport.ignored.map((i) => <li key={i.path} className="break-all">{i.path} — {i.reason}</li>)}
            {lastImport.ignoredCount > lastImport.ignored.length && <li>e mais {lastImport.ignoredCount - lastImport.ignored.length}…</li>}
          </ul>
        </div>
      )}

      <div className="text-xs text-fg-muted flex flex-col gap-1.5">
        <p>
          <strong className="text-fg-muted">Como enviar:</strong> um .zip com o <code>index.html</code> na raiz (ou dentro de uma única pasta),
          com CSS, JavaScript, imagens e fontes; ou só um .html. Até 10 MB no ZIP, 25 MB descompactado e 300 arquivos.
        </p>
        <p>
          O site roda isolado: ele não acessa o ArenaHub nem o armazenamento do navegador (cookies, localStorage). Links para fora devem abrir em nova aba
          (<code>{'target="_blank"'}</code>).
        </p>
        {bookingUrl && (
          <div className="flex items-center gap-2 pt-1">
            <span className="shrink-0">Link de agendamento para o botão do seu site:</span>
            <button type="button" onClick={copyBookingUrl} className="inline-flex items-center gap-1 text-link hover:text-link font-medium break-all text-left">
              <Copy size={12} className="shrink-0" /> {bookingUrl}
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        onConfirm={handleRemove}
        title="Remover site importado"
        message="Apagar os arquivos do site importado? A página pública volta a exibir a página do editor. Para usar o site de novo você precisará enviá-lo outra vez."
        confirmLabel="Remover"
        loading={removing}
      />
    </div>
  )
}
