import type { LandingSectionsContent } from './types'

export function GallerySection({ content }: { content: LandingSectionsContent }) {
  if (content.galleryPhotoUrls.length === 0) return null
  return (
    <section className="w-full">
      <div className="max-w-5xl mx-auto py-14 px-4">
        <h2 className="text-3xl font-extrabold text-gray-900 dark:text-gray-50 mb-8 uppercase">Galeria</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {content.galleryPhotoUrls.map((url) => (
            <img key={url} src={url} alt="" className="w-full aspect-square object-cover rounded-lg hover:opacity-90 transition-opacity" />
          ))}
        </div>
      </div>
    </section>
  )
}
