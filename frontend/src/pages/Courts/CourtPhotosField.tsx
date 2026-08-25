import { useCallback, useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import * as courtsApi from '../../api/courts.api'

export const MAX_COURT_PHOTOS = 8

/** Foto escolhida mas ainda não enviada (quadra sendo criada). */
export interface PendingPhoto {
  data: string
  mimeType: string
  preview: string
}

// O navegador redimensiona antes de enviar: o backend guarda os bytes no banco,
// então uma foto de celular crua (5-10 MB) não pode subir do jeito que veio.
const MAX_DIMENSION = 1600
const JPEG_QUALITY = 0.82

export async function fileToPhoto(file: File): Promise<PendingPhoto> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo'))
    reader.readAsDataURL(file)
  })

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Arquivo não é uma imagem válida'))
    image.src = dataUrl
  })

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Não foi possível processar a imagem')
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

  const resized = canvas.toDataURL('image/jpeg', JPEG_QUALITY)
  return { mimeType: 'image/jpeg', data: resized.split(',')[1], preview: resized }
}

interface CourtPhotosFieldProps {
  /** Quadra existente: as fotos sobem na hora. Sem id (criação): ficam pendentes. */
  courtId?: string
  pending: PendingPhoto[]
  onPendingChange: (photos: PendingPhoto[]) => void
}

export function CourtPhotosField({ courtId, pending, onPendingChange }: CourtPhotosFieldProps) {
  const [photoIds, setPhotoIds] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!courtId) { setPhotoIds([]); return }
    setLoading(true)
    try {
      const photos = await courtsApi.listCourtPhotos(courtId)
      setPhotoIds(photos.map((p) => p.id))
    } catch {
      toast.error('Erro ao carregar as fotos da quadra')
    } finally {
      setLoading(false)
    }
  }, [courtId])

  useEffect(() => { load() }, [load])

  const total = photoIds.length + pending.length

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    const room = MAX_COURT_PHOTOS - total
    if (room <= 0) {
      toast.error(`Máximo de ${MAX_COURT_PHOTOS} fotos por quadra`)
      return
    }

    const chosen = Array.from(files).slice(0, room)
    if (chosen.length < files.length) {
      toast.error(`Só cabem mais ${room} foto(s) nesta quadra`)
    }

    setBusy(true)
    try {
      const prepared: PendingPhoto[] = []
      for (const file of chosen) {
        try {
          prepared.push(await fileToPhoto(file))
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Erro ao processar a imagem')
        }
      }
      if (prepared.length === 0) return

      // Quadra já existe: envia agora. Quadra nova: guarda até salvar.
      if (courtId) {
        for (const photo of prepared) {
          try {
            const created = await courtsApi.uploadCourtPhoto(courtId, { data: photo.data, mimeType: photo.mimeType })
            setPhotoIds((prev) => [...prev, created.id])
          } catch (err: unknown) {
            const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
            toast.error(msg ?? 'Erro ao enviar a foto')
          }
        }
      } else {
        onPendingChange([...pending, ...prepared])
      }
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function removeSaved(photoId: string) {
    if (!courtId) return
    setBusy(true)
    try {
      await courtsApi.deleteCourtPhoto(courtId, photoId)
      setPhotoIds((prev) => prev.filter((id) => id !== photoId))
    } catch {
      toast.error('Erro ao excluir a foto')
    } finally {
      setBusy(false)
    }
  }

  function removePending(index: number) {
    onPendingChange(pending.filter((_, i) => i !== index))
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Fotos da quadra</label>
        <span className="text-xs text-gray-400 dark:text-gray-500">{total}/{MAX_COURT_PHOTOS}</span>
      </div>
      <p className="text-xs text-gray-400 dark:text-gray-500">
        Aparecem no link público de agendamento. A primeira foto é a capa.
      </p>

      {loading ? (
        <div className="flex justify-center py-4"><Spinner size="sm" className="text-orange-500" /></div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {photoIds.map((id) => (
            <div key={id} className="relative aspect-video rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 group">
              <img src={courtsApi.courtPhotoUrl(id)} alt="Foto da quadra" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => removeSaved(id)}
                disabled={busy}
                title="Excluir foto"
                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 transition-colors disabled:opacity-50"
              >
                <X size={13} />
              </button>
            </div>
          ))}

          {pending.map((photo, i) => (
            <div key={`pending-${i}`} className="relative aspect-video rounded-lg overflow-hidden border-2 border-dashed border-orange-300 dark:border-orange-700">
              <img src={photo.preview} alt="Foto a enviar" className="w-full h-full object-cover" />
              <span className="absolute bottom-0 inset-x-0 bg-orange-500/90 text-white text-[10px] text-center py-0.5">
                ao salvar
              </span>
              <button
                type="button"
                onClick={() => removePending(i)}
                title="Remover foto"
                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
              >
                <X size={13} />
              </button>
            </div>
          ))}

          {total < MAX_COURT_PHOTOS && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="aspect-video rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 flex flex-col items-center justify-center gap-1 text-gray-400 dark:text-gray-500 hover:border-orange-400 hover:text-orange-500 transition-colors disabled:opacity-50"
            >
              {busy ? <Spinner size="sm" /> : <><ImagePlus size={18} /><span className="text-[11px]">Adicionar</span></>}
            </button>
          )}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
    </div>
  )
}
