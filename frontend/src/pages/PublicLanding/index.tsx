import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Spinner } from '../../components/ui/Spinner'
import { LandingPageView } from '../../components/landing/sections/LandingPageView'
import * as landingPageApi from '../../api/landingPage.api'
import type { LandingSectionsContent } from '../../components/landing/sections/types'
import type { PublicLandingPage } from '../../types/landingPage'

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
    galleryPhotoUrls: page.gallery.map((a) => landingPageApi.landingPhotoUrl(a.id)),
    showCourtsHighlight: page.courts.length > 0,
    courts: page.courts,
  }
}

export default function PublicLandingPage() {
  const { slug } = useParams<{ slug: string }>()
  const [page, setPage] = useState<PublicLandingPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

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

  return (
    <div className="min-h-screen">
      <LandingPageView content={toContent(page)} />
    </div>
  )
}
