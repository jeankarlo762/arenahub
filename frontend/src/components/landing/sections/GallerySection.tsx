import type { LandingSectionsContent } from './types'

export function GallerySection({ content }: { content: LandingSectionsContent }) {
  if (content.galleryPhotoUrls.length === 0) return null
  return (
    <section className="max-w-4xl mx-auto py-10 px-4">
      <h2 className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-4">Galeria</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {content.galleryPhotoUrls.map((url) => (
          <img key={url} src={url} alt="" className="w-full aspect-square object-cover rounded-lg" />
        ))}
      </div>
    </section>
  )
}
