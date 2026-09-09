import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import * as landingPageApi from '../../api/landingPage.api'
import { fileToPhoto } from '../Courts/CourtPhotosField'
import type { LandingPageAsset } from '../../types/landingPage'

const MAX_GALLERY = 8

interface LandingImagesFieldProps {
  assets: LandingPageAsset[]
  onChange: () => void
}

export function LandingImagesField({ assets, onChange }: LandingImagesFieldProps) {
  const [busy, setBusy] = useState<'hero' | 'gallery' | 'logo' | null>(null)
  const heroInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)

  const hero = assets.find((a) => a.kind === 'HERO') ?? null
  const logo = assets.find((a) => a.kind === 'LOGO') ?? null
  const gallery = assets.filter((a) => a.kind === 'GALLERY')

  async function handleUpload(kind: 'HERO' | 'GALLERY' | 'LOGO', files: FileList | null) {
    if (!files || files.length === 0) return
    if (kind === 'GALLERY') {
      const room = MAX_GALLERY - gallery.length
      if (room <= 0) {
        toast.error(`Máximo de ${MAX_GALLERY} fotos na galeria`)
        return
      }
    }

    setBusy(kind === 'HERO' ? 'hero' : kind === 'LOGO' ? 'logo' : 'gallery')
    try {
      const chosen = kind === 'GALLERY' ? Array.from(files).slice(0, MAX_GALLERY - gallery.length) : [files[0]]
      for (const file of chosen) {
        try {
          const photo = await fileToPhoto(file)
          await landingPageApi.addLandingPageAsset({ kind, data: photo.data, mimeType: photo.mimeType })
        } catch (err: unknown) {
          const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
          toast.error(msg ?? (err instanceof Error ? err.message : 'Erro ao enviar imagem'))
        }
      }
      onChange()
    } finally {
      setBusy(null)
      if (heroInputRef.current) heroInputRef.current.value = ''
      if (galleryInputRef.current) galleryInputRef.current.value = ''
      if (logoInputRef.current) logoInputRef.current.value = ''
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
      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Logo</label>
        <p className="text-xs text-gray-400 dark:text-gray-500 mb-2 -mt-1">Aparece como um selo sobre a capa do Hero — use uma imagem quadrada, de preferência com fundo transparente.</p>
        {logo ? (
          <div className="relative w-24 h-24 rounded-full overflow-hidden border border-gray-200 dark:border-gray-700 group bg-white">
            <img src={landingPageApi.landingPhotoUrl(logo.id)} alt="Logo" className="w-full h-full object-contain" />
            <button
              type="button"
              onClick={() => handleRemove(logo.id)}
              className="absolute top-0.5 right-0.5 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
            >
              <X size={13} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            disabled={busy === 'logo'}
            className="w-24 h-24 rounded-full border-2 border-dashed border-gray-300 dark:border-gray-600 flex flex-col items-center justify-center gap-1 text-gray-400 dark:text-gray-500 hover:border-orange-400 hover:text-orange-500 transition-colors disabled:opacity-50"
          >
            {busy === 'logo' ? <Spinner size="sm" /> : <><ImagePlus size={16} /><span className="text-[10px]">Adicionar</span></>}
          </button>
        )}
        <input ref={logoInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleUpload('LOGO', e.target.files)} />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Imagem de capa (hero)</label>
        {hero ? (
          <div className="relative w-full max-w-sm aspect-video rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 group">
            <img src={landingPageApi.landingPhotoUrl(hero.id)} alt="Capa" className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => handleRemove(hero.id)}
              className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
            >
              <X size={13} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => heroInputRef.current?.click()}
            disabled={busy === 'hero'}
            className="w-full max-w-sm aspect-video rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 flex flex-col items-center justify-center gap-1 text-gray-400 dark:text-gray-500 hover:border-orange-400 hover:text-orange-500 transition-colors disabled:opacity-50"
          >
            {busy === 'hero' ? <Spinner size="sm" /> : <><ImagePlus size={18} /><span className="text-[11px]">Adicionar capa</span></>}
          </button>
        )}
        <input ref={heroInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleUpload('HERO', e.target.files)} />
      </div>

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
        <input ref={galleryInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => handleUpload('GALLERY', e.target.files)} />
      </div>
    </div>
  )
}
