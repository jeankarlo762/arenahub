import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import * as landingPageApi from '../../api/landingPage.api'
import { fileToPhoto } from '../Courts/CourtPhotosField'
import type { LandingPageAsset } from '../../types/landingPage'

const MAX_GALLERY = 8

type SingleKind = 'HERO' | 'LOGO' | 'ABOUT' | 'DIFFERENTIALS'

interface LandingImagesFieldProps {
  assets: LandingPageAsset[]
  onChange: () => void
}

export function LandingImagesField({ assets, onChange }: LandingImagesFieldProps) {
  const [busy, setBusy] = useState<SingleKind | 'gallery' | null>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  const gallery = assets.filter((a) => a.kind === 'GALLERY')

  async function uploadSingle(kind: SingleKind, files: FileList | null) {
    if (!files || files.length === 0) return
    setBusy(kind)
    try {
      const photo = await fileToPhoto(files[0])
      await landingPageApi.addLandingPageAsset({ kind, data: photo.data, mimeType: photo.mimeType })
      onChange()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(msg ?? (err instanceof Error ? err.message : 'Erro ao enviar imagem'))
    } finally {
      setBusy(null)
    }
  }

  async function handleGalleryUpload(files: FileList | null) {
    if (!files || files.length === 0) return
    const room = MAX_GALLERY - gallery.length
    if (room <= 0) {
      toast.error(`Máximo de ${MAX_GALLERY} fotos na galeria`)
      return
    }
    setBusy('gallery')
    try {
      const chosen = Array.from(files).slice(0, room)
      for (const file of chosen) {
        try {
          const photo = await fileToPhoto(file)
          await landingPageApi.addLandingPageAsset({ kind: 'GALLERY', data: photo.data, mimeType: photo.mimeType })
        } catch (err: unknown) {
          const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
          toast.error(msg ?? (err instanceof Error ? err.message : 'Erro ao enviar imagem'))
        }
      }
      onChange()
    } finally {
      setBusy(null)
      if (galleryInputRef.current) galleryInputRef.current.value = ''
    }
  }

  async function handleRemove(assetId: string) {
    try {
      await landingPageApi.removeLandingPageAsset(assetId)
      onChange()
    } catch {
      toast.error('Erro ao remover imagem')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <SingleSlot
        kind="LOGO"
        label="Logo"
        hint="Aparece como um selo sobre a capa do Hero — use uma imagem quadrada, de preferência com fundo transparente."
        shape="circle"
        asset={assets.find((a) => a.kind === 'LOGO') ?? null}
        busy={busy === 'LOGO'}
        onUpload={(files) => uploadSingle('LOGO', files)}
        onRemove={handleRemove}
      />

      <SingleSlot
        kind="HERO"
        label="Imagem de capa (hero)"
        shape="wide"
        asset={assets.find((a) => a.kind === 'HERO') ?? null}
        busy={busy === 'HERO'}
        onUpload={(files) => uploadSingle('HERO', files)}
        onRemove={handleRemove}
      />

      <SingleSlot
        kind="ABOUT"
        label="Foto da seção Sobre"
        hint="Sem essa foto, a página usa uma imagem genérica ilustrativa no lugar."
        shape="wide"
        asset={assets.find((a) => a.kind === 'ABOUT') ?? null}
        busy={busy === 'ABOUT'}
        onUpload={(files) => uploadSingle('ABOUT', files)}
        onRemove={handleRemove}
      />

      <SingleSlot
        kind="DIFFERENTIALS"
        label="Foto da seção Diferenciais"
        hint="Sem essa foto, a página usa uma imagem genérica ilustrativa no lugar."
        shape="tall"
        asset={assets.find((a) => a.kind === 'DIFFERENTIALS') ?? null}
        busy={busy === 'DIFFERENTIALS'}
        onUpload={(files) => uploadSingle('DIFFERENTIALS', files)}
        onRemove={handleRemove}
      />

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Galeria</label>
          <span className="text-xs text-gray-400 dark:text-gray-500">{gallery.length}/{MAX_GALLERY}</span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {gallery.map((asset) => (
            <div key={asset.id} className="relative aspect-video rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 group">
              <img src={landingPageApi.landingPhotoUrl(asset.id)} alt="Galeria" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => handleRemove(asset.id)}
                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
              >
                <X size={13} />
              </button>
            </div>
          ))}
          {gallery.length < MAX_GALLERY && (
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              disabled={busy === 'gallery'}
              className="aspect-video rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 flex flex-col items-center justify-center gap-1 text-gray-400 dark:text-gray-500 hover:border-orange-400 hover:text-orange-500 transition-colors disabled:opacity-50"
            >
              {busy === 'gallery' ? <Spinner size="sm" /> : <><ImagePlus size={18} /><span className="text-[11px]">Adicionar</span></>}
            </button>
          )}
        </div>
        <input ref={galleryInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => handleGalleryUpload(e.target.files)} />
      </div>
    </div>
  )
}

// Um único slot de foto (substitui a anterior ao enviar outra) — usado por
// Logo/Hero/Sobre/Diferenciais, que só têm uma imagem cada. `shape` controla
// só a moldura de preview (galeria continua com seu próprio grid, à parte).
function SingleSlot({
  label,
  hint,
  shape,
  asset,
  busy,
  onUpload,
  onRemove,
}: {
  kind: SingleKind
  label: string
  hint?: string
  shape: 'circle' | 'wide' | 'tall'
  asset: LandingPageAsset | null
  busy: boolean
  onUpload: (files: FileList | null) => void
  onRemove: (assetId: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const boxClass = shape === 'circle'
    ? 'w-24 h-24 rounded-full'
    : shape === 'tall'
    ? 'w-full max-w-[220px] aspect-[3/4] rounded-lg'
    : 'w-full max-w-sm aspect-video rounded-lg'

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{label}</label>
      {hint && <p className="text-xs text-gray-400 dark:text-gray-500 mb-2 -mt-1">{hint}</p>}
      {asset ? (
        <div className={`relative overflow-hidden border border-gray-200 dark:border-gray-700 group bg-white ${boxClass}`}>
          <img src={landingPageApi.landingPhotoUrl(asset.id)} alt={label} className={`w-full h-full ${shape === 'circle' ? 'object-contain' : 'object-cover'}`} />
          <button
            type="button"
            onClick={() => onRemove(asset.id)}
            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
          >
            <X size={13} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className={`border-2 border-dashed border-gray-300 dark:border-gray-600 flex flex-col items-center justify-center gap-1 text-gray-400 dark:text-gray-500 hover:border-orange-400 hover:text-orange-500 transition-colors disabled:opacity-50 ${boxClass}`}
        >
          {busy ? <Spinner size="sm" /> : <><ImagePlus size={18} /><span className="text-[11px]">Adicionar</span></>}
        </button>
      )}
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { onUpload(e.target.files); if (inputRef.current) inputRef.current.value = '' }} />
    </div>
  )
}
