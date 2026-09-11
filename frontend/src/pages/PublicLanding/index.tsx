import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Spinner } from '../../components/ui/Spinner'
import { LandingPageView } from '../../components/landing/sections/LandingPageView'
import { FloatingWhatsAppButton } from '../../components/landing/sections/FloatingWhatsAppButton'
import { LandingDarkModeToggle } from '../../components/landing/sections/LandingDarkModeToggle'
import { usePublicSiteDarkMode } from '../../hooks/usePublicSiteDarkMode'
import * as landingPageApi from '../../api/landingPage.api'
import type { LandingSectionsContent } from '../../components/landing/sections/types'
import type { PublicLandingPage } from '../../types/landingPage'

const LANDING_CREAM_LIGHT = '#fbf7ee'
const LANDING_CREAM_DARK = '#201811'

/** A cor de "theme-color" também pinta a área de rebote ao rolar além do
 * limite da página (e a barra do navegador no mobile). O app inteiro usa o
 * vermelho da marca (#B80000, ver index.html), mas isso destoa da landing
 * page, que tem sua própria paleta cor de creme. Troca a meta tag enquanto
 * essa página está montada e devolve o vermelho ao sair. */
function useLandingThemeColor(isDark: boolean) {
  const originalRef = useRef<string | null>(null)

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    originalRef.current = meta?.getAttribute('content') ?? null
    return () => {
      if (meta && originalRef.current !== null) meta.setAttribute('content', originalRef.current)
    }
  }, [])

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', isDark ? LANDING_CREAM_DARK : LANDING_CREAM_LIGHT)
  }, [isDark])
}

function toContent(page: PublicLandingPage): LandingSectionsContent {
  return {
    tenantName: page.tenantName,
    heroTitle: page.heroTitle,
    heroSubtitle: page.heroSubtitle,
    aboutText: page.aboutText,
    themeColor: page.themeColor,
    ctaLabel: page.ctaLabel,
    ctaUrl: page.bookingSlug ? `/agendamento/${page.bookingSlug}` : null,
    contactPhone: page.contactPhone,
    contactEmail: page.contactEmail,
    instagram: page.instagram,
    whatsapp: page.whatsapp,
    address: page.address,
    heroPhotoUrl: page.hero ? landingPageApi.landingPhotoUrl(page.hero.id) : null,
    logoPhotoUrl: page.logo ? landingPageApi.landingPhotoUrl(page.logo.id) : null,
    aboutPhotoUrl: page.aboutPhoto ? landingPageApi.landingPhotoUrl(page.aboutPhoto.id) : null,
    differentialsPhotoUrl: page.differentialsPhoto ? landingPageApi.landingPhotoUrl(page.differentialsPhoto.id) : null,
    galleryPhotoUrls: page.gallery.map((a) => landingPageApi.landingPhotoUrl(a.id)),
    showCourtsHighlight: page.courts.length > 0,
    courts: page.courts,
    differentials: page.differentials,
    testimonials: page.testimonials,
    businessHours: page.businessHours,
  }
}

export default function PublicLandingPage() {
  const { slug } = useParams<{ slug: string }>()
  const [page, setPage] = useState<PublicLandingPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  const { dark, toggle: toggleDark } = usePublicSiteDarkMode()
  useLandingThemeColor(dark)

  useEffect(() => {
    if (!slug) return
    landingPageApi.getPublicLandingPage(slug)
      .then(setPage)
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false))
  }, [slug])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size="lg" className="text-orange-500" />
      </div>
    )
  }

  if (notFound || !page) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-2 text-gray-500 dark:text-gray-400 px-4 text-center">
        <p className="text-lg font-semibold">Página não encontrada</p>
        <p className="text-sm">Esse endereço não existe ou a página ainda não foi publicada.</p>
      </div>
    )
  }

  const content = toContent(page)
  return (
    <div className="min-h-screen landing-page-scope">
      <LandingPageView content={content} />
      <FloatingWhatsAppButton content={content} />
      <LandingDarkModeToggle dark={dark} onToggle={toggleDark} accent={content.themeColor || '#f97316'} />
    </div>
  )
}
