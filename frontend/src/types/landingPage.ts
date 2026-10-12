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

/** O que /site/:slug exibe: a página montada pelo editor ou o site estático importado. */
export type LandingMode = 'BUILDER' | 'IMPORTED'

export interface ImportedSiteInfo {
  name: string | null
  entry: string
  fileCount: number
  totalBytes: number
  importedAt: string | null
}

export interface ImportSiteResult {
  fileCount: number
  totalBytes: number
  entry: string
  ignored: { path: string; reason: string }[]
  ignoredCount: number
}

export interface LandingPageAdmin {
  id: string
  tenantId: string
  published: boolean
  mode: LandingMode
  importedSite: ImportedSiteInfo | null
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
  mode: LandingMode
  /** Caminho (relativo à API) do site importado, quando mode = IMPORTED. */
  siteUrl: string | null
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
