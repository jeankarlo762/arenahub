export interface LandingPageAsset {
  id: string
  kind: 'HERO' | 'GALLERY'
  mimeType: string
  sortOrder: number
  createdAt: string
}

export interface LandingPageAdmin {
  id: string
  tenantId: string
  published: boolean
  heroTitle: string | null
  heroSubtitle: string | null
  aboutText: string | null
  themeColor: string | null
  ctaLabel: string | null
  contactPhone: string | null
  contactEmail: string | null
  instagram: string | null
  whatsapp: string | null
  address: string | null
  showCourtsHighlight: boolean
  assets: LandingPageAsset[]
  landingSlug: string | null
  bookingSlug: string | null
  tenantName: string
}

export interface UpdateLandingPageInput {
  landingSlug?: string | null
  heroTitle?: string | null
  heroSubtitle?: string | null
  aboutText?: string | null
  themeColor?: string | null
  ctaLabel?: string | null
  contactPhone?: string | null
  contactEmail?: string | null
  instagram?: string | null
  whatsapp?: string | null
  address?: string | null
  showCourtsHighlight?: boolean
}

export interface PublicLandingCourt {
  id: string
  name: string
  type: string
  description: string | null
  photoId: string | null
}

export interface PublicLandingPage {
  tenantName: string
  bookingSlug: string | null
  heroTitle: string | null
  heroSubtitle: string | null
  aboutText: string | null
  themeColor: string | null
  ctaLabel: string | null
  contactPhone: string | null
  contactEmail: string | null
  instagram: string | null
  whatsapp: string | null
  address: string | null
  hero: { id: string } | null
  gallery: { id: string }[]
  courts: PublicLandingCourt[]
}
