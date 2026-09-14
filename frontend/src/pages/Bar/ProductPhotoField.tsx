import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import * as barApi from '../../api/bar.api'

/** Foto escolhida mas ainda não enviada (produto sendo criado). */
export interface PendingPhoto {
  data: string
  mimeType: string
  preview: string
}

// O navegador redimensiona antes de enviar: o backend guarda os bytes no
// banco, então uma foto de celular crua (5-10 MB) não pode subir do jeito
// que veio. 500px no maior lado é o alvo pedido pro produto (miniatura de
// catálogo, não precisa de mais resolução que isso).
const MAX_DIMENSION = 500
const JPEG_QUALITY = 0.85

export async function fileToProductPhoto(file: File): Promise<PendingPhoto> {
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

interface ProductPhotoFieldProps {
  /** Produto existente: a foto sobe na hora. Sem id (criação): fica pendente. */
  productId?: string
  /** Foto já salva (produto existente, carregada junto com o produto). */
  photo?: { id: string } | null
  pending: PendingPhoto | null
  onPendingChange: (photo: PendingPhoto | null) => void
  /** Avisa o formulário quando a foto salva muda (upload/remoção imediata). */
  onPhotoChange?: (photo: { id: string } | null) => void
}

export function ProductPhotoField({ productId, photo, pending, onPendingChange, onPhotoChange }: ProductPhotoFieldProps) {
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function handleFile(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const prepared = await fileToProductPhoto(file)

      // Produto já existe: envia agora. Produto novo: guarda até salvar.
      if (productId) {
        try {
          const created = await barApi.setProductPhoto(productId, { data: prepared.data, mimeType: prepared.mimeType })
          onPhotoChange?.({ id: created.id })
        } catch (err: unknown) {
          const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
          toast.error(msg ?? 'Erro ao enviar a foto')
        }
      } else {
        onPendingChange(prepared)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao processar a imagem')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function removeSaved() {
    if (!productId) return
    setBusy(true)
    try {
      await barApi.removeProductPhoto(productId)
      onPhotoChange?.(null)
    } catch {
      toast.error('Erro ao excluir a foto')
    } finally {
      setBusy(false)
    }
  }

  function removePending() {
    onPendingChange(null)
  }

  const previewUrl = pending?.preview ?? (photo ? barApi.productPhotoUrl(photo.id) : null)

  return (
    <div className="flex flex-col gap-2">
      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Foto do produto</label>
      <p className="text-xs text-gray-400 dark:text-gray-500">Redimensionada automaticamente para até 500x500.</p>

      <div className="relative w-28 h-28 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex items-center justify-center">
        {previewUrl ? (
          <>
            <img src={previewUrl} alt="Foto do produto" className="w-full h-full object-cover" />
            {pending && (
              <span className="absolute bottom-0 inset-x-0 bg-orange-500/90 text-white text-[10px] text-center py-0.5">
                ao salvar
              </span>
            )}
            <button
              type="button"
              onClick={pending ? removePending : removeSaved}
              disabled={busy}
              title="Remover foto"
              className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 transition-colors disabled:opacity-50"
            >
              <X size={13} />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="w-full h-full flex flex-col items-center justify-center gap-1 text-gray-400 dark:text-gray-500 hover:text-orange-500 transition-colors disabled:opacity-50"
          >
            {busy ? <Spinner size="sm" /> : <><ImagePlus size={20} /><span className="text-[11px]">Adicionar</span></>}
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
    </div>
  )
}
