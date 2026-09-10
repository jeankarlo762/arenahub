import type { LandingSectionsContent } from './types'

export function GallerySection({ content }: { content: LandingSectionsContent }) {
  if (content.galleryPhotoUrls.length === 0) return null
  return (
    <section className="w-full" style={{ background: 'var(--lp-creme-2)' }}>
      <div className="mx-auto py-20" style={{ width: 'min(1180px, 90vw)' }}>
        <h2 className="text-3xl sm:text-4xl mb-8 uppercase" style={{ color: 'var(--lp-tinta)' }}>Galeria</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {content.galleryPhotoUrls.map((url) => (
            <img
              key={url}
              src={url}
              alt=""
              className="w-full aspect-square object-cover rounded-[14px] hover:opacity-90 transition-opacity"
              style={{ boxShadow: 'var(--lp-sombra)' }}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
