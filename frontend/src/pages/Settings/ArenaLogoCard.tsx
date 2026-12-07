import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { ImagePlus, Trash2, Store } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import * as arenaApi from '../../api/arena.api'
import { errMsg } from '../../utils/apiError'

// Logo da arena: aparece no seletor da barra lateral (nome + cidade). O navegador reduz a imagem antes de
// enviar — o backend guarda os bytes no banco e limita a 2 MB.
const MAX_DIMENSION = 512
const ACCEPT = 'image/png,image/jpeg,image/webp'

/** Lê o arquivo, reduz para no máximo 512px no maior lado e mantém a transparência do PNG/WEBP. */
export async function fileToLogoDataUrl(file: File): Promise<string> {
  if (!ACCEPT.split(',').includes(file.type)) throw new Error('Use uma imagem JPG, PNG ou WEBP')

  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo'))
    reader.readAsDataURL(file)
  })
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Arquivo não é uma imagem válida'))
    image.src = src
  })

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Não foi possível processar a imagem')

  if (file.type === 'image/jpeg') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.9)
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

export function ArenaLogoCard() {
  const [logoId, setLogoId] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    arenaApi.getArena()
      .then((a) => setLogoId(a?.logoId ?? null))
      .catch(() => { /* sem logo: o card só mostra o estado vazio */ })
      .finally(() => setLoaded(true))
  }, [])

  function notifyArenaChanged() {
    // O seletor da barra lateral só carrega ao montar; este aviso faz ele buscar a logo nova.
    window.dispatchEvent(new Event(arenaApi.ARENA_UPDATED_EVENT))
  }

  async function handleFile(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const data = await fileToLogoDataUrl(file)
      const saved = await arenaApi.setArenaLogo(data)
      setLogoId(saved.logoId)
      setFailed(false)
      notifyArenaChanged()
      toast.success('Logo atualizada')
    } catch (err) {
      toast.error(errMsg(err) ?? (err instanceof Error ? err.message : 'Erro ao enviar a logo'))
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function handleRemove() {
    setBusy(true)
    try {
      await arenaApi.removeArenaLogo()
      setLogoId(null)
      notifyArenaChanged()
      toast.success('Logo removida')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover a logo')
    } finally {
      setBusy(false)
    }
  }

  const hasLogo = !!logoId && !failed

  return (
    <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden">
      <div className="px-5 py-3 border-b border-border">
        <p className="text-sm font-semibold tracking-tight text-fg-muted">Logo da arena</p>
      </div>
      <div className="px-5 py-4 flex items-center gap-4 flex-wrap">
        <div className="w-20 h-20 rounded-xl border border-border bg-white flex items-center justify-center overflow-hidden shrink-0">
          {hasLogo ? (
            <img
              src={arenaApi.arenaLogoUrl(logoId)}
              alt="Logo da arena"
              onError={() => setFailed(true)}
              className="w-full h-full object-contain p-1"
            />
          ) : (
            <Store size={28} className="text-gray-300" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-fg">{hasLogo ? 'Logo cadastrada' : 'Nenhuma logo cadastrada'}</p>
          <p className="text-xs text-fg-muted">
            Aparece no topo do menu lateral, junto do nome e da cidade da arena. JPG, PNG ou WEBP; de preferência quadrada.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => void handleFile(e.target.files?.[0])} />
          <Button variant="secondary" onClick={() => inputRef.current?.click()} loading={busy} disabled={!loaded}>
            <ImagePlus size={15} /> {hasLogo ? 'Trocar logo' : 'Enviar logo'}
          </Button>
          {hasLogo && (
            <Button variant="danger" onClick={() => void handleRemove()} disabled={busy} aria-label="Remover logo">
              <Trash2 size={15} />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
