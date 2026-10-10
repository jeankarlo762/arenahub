export interface LandingPageAsset {
  id: string
  kind: 'HERO' | 'GALLERY' | 'LOGO' | 'ABOUT' | 'DIFFERENTIALS'
  mimeType: string
  sortOrder: number
  createdAt: string
}

export interface LandingDifferential {
  title: string
  description: string
}

export interface LandingTestimonial {
  text: string
  author: string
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
  differentials: LandingDifferential[]
  testimonials: LandingTestimonial[]
  assets: LandingPageAsset[]
  customMode: boolean
  importedProject: { fileName: string | null; importedAt: string | null; fileCount: number; totalBytes: number } | null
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
  differentials?: LandingDifferential[]
  testimonials?: LandingTestimonial[]
}

export interface PublicLandingCourt {
  id: string
  name: string
  type: string
  description: string | null
  photoId: string | null
  pricePerSlot: number | null
}

export interface LandingShiftHours {
  key: string
  name: string
  startTime: string
  endTime: string
}

export interface PublicLandingPage {
  custom: boolean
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
  logo: { id: string } | null
  aboutPhoto: { id: string } | null
  differentialsPhoto: { id: string } | null
  gallery: { id: string }[]
  courts: PublicLandingCourt[]
  differentials: LandingDifferential[]
  testimonials: LandingTestimonial[]
  shifts: LandingShiftHours[]
}
