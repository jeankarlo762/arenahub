// Forma de conteúdo compartilhada entre o preview do editor (LandingPageEditor)
// e a página pública (PublicLanding) — as duas renderizam os MESMOS
// componentes de seção, alimentados por este shape, pra nunca divergir entre
// o que o admin vê no preview e o que é publicado.
export interface LandingCourtPreview {
  id: string
  name: string
  type: string
  description: string | null
  photoId: string | null
  pricePerSlot: number | null
}

export interface LandingDifferentialPreview {
  title: string
  description: string
}

export interface LandingTestimonialPreview {
  text: string
  author: string
}

// Turnos (Manhã/Tarde/Noite) ativos — substituem o antigo horário por dia da
// semana. A arena fica sempre aberta, todos os dias, dentro desses turnos.
export interface LandingShiftPreview {
  key: 'MANHA' | 'TARDE' | 'NOITE'
  startTime: string
  endTime: string
}

export interface LandingSectionsContent {
  tenantName: string
  heroTitle: string | null
  heroSubtitle: string | null
  aboutText: string | null
  themeColor: string | null
  ctaLabel: string | null
  ctaUrl: string | null
  contactPhone: string | null
  contactEmail: string | null
  instagram: string | null
  whatsapp: string | null
  address: string | null
  heroPhotoUrl: string | null
  logoPhotoUrl: string | null
  aboutPhotoUrl: string | null
  differentialsPhotoUrl: string | null
  galleryPhotoUrls: string[]
  showCourtsHighlight: boolean
  courts: LandingCourtPreview[]
  differentials: LandingDifferentialPreview[]
  testimonials: LandingTestimonialPreview[]
  shifts: LandingShiftPreview[]
}
