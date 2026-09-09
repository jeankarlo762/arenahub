import { MapPin } from 'lucide-react'
import { courtPhotoUrl } from '../../../api/courts.api'
import type { LandingSectionsContent } from './types'

export function CourtsHighlightSection({ content }: { content: LandingSectionsContent }) {
  if (!content.showCourtsHighlight || content.courts.length === 0) return null
  const accent = content.themeColor || '#f97316'

  return (
    <section className="max-w-4xl mx-auto py-10 px-4">
      <h2 className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-4">Nossas quadras</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {content.courts.map((court) => (
          <div key={court.id} className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden bg-white dark:bg-gray-900">
            <div className="aspect-video bg-gray-100 dark:bg-gray-800">
              {court.photoId && (
                <img src={courtPhotoUrl(court.photoId)} alt={court.name} className="w-full h-full object-cover" />
              )}
            </div>
            <div className="p-4">
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{court.name}</p>
              <p className="text-xs font-medium uppercase tracking-wide" style={{ color: accent }}>
                <MapPin size={11} className="inline -mt-0.5 mr-1" />{court.type}
              </p>
              {court.description && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{court.description}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
