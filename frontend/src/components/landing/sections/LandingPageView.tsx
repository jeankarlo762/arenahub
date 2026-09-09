import { HeroSection } from './HeroSection'
import { AboutSection } from './AboutSection'
import { CourtsHighlightSection } from './CourtsHighlightSection'
import { GallerySection } from './GallerySection'
import { ContactSection } from './ContactSection'
import type { LandingSectionsContent } from './types'

/** Composição das seções — usada tanto pelo preview do editor quanto pela
 * página pública, pra nunca divergirem entre si (ver types.ts). */
export function LandingPageView({ content }: { content: LandingSectionsContent }) {
  return (
    <div className="bg-white dark:bg-gray-950">
      <div className="p-4">
        <HeroSection content={content} />
      </div>
      <AboutSection content={content} />
      <CourtsHighlightSection content={content} />
      <GallerySection content={content} />
      <ContactSection content={content} />
    </div>
  )
}
