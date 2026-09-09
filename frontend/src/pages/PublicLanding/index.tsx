import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Spinner } from '../../components/ui/Spinner'
import { LandingPageView } from '../../components/landing/sections/LandingPageView'
import { FloatingWhatsAppButton } from '../../components/landing/sections/FloatingWhatsAppButton'
import { LandingDarkModeToggle } from '../../components/landing/sections/LandingDarkModeToggle'
import * as landingPageApi from '../../api/landingPage.api'
import type { LandingSectionsContent } from '../../components/landing/sections/types'
import type { PublicLandingPage } from '../../types/landingPage'

const LANDING_CREAM_LIGHT = '#fbf7ee'
const LANDING_CREAM_DARK = '#201811'
const LANDING_DARK_STORAGE_KEY = 'landingDarkMode'

/** Modo escuro próprio da landing pública — independente do toggle do painel
 * admin (`useUIStore`, key "darkMode"). Quem visita o site é o cliente final,
 * não um admin logado, então o padrão segue a preferência do sistema em vez
 * de herdar o que ficou salvo de uma sessão de admin no mesmo navegador.
 * Restaura a classe "dark" do <html> ao estado anterior quando sai da
 * página, pra não vazar pro resto do app numa SPA. */
function useLandingDarkMode() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem(LANDING_DARK_STORAGE_KEY)
    if (saved !== null) return saved === 'true'
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })

  useEffect(() => {
    const original = document.documentElement.classList.contains('dark')
    return () => {
      document.documentElement.classList.toggle('dark', original)
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  const toggle = () => {
    setDark((d) => {
      const next = !d
      localStorage.setItem(LANDING_DARK_STORAGE_KEY, String(next))
      return next
    })
  }

  return { dark, toggle }
}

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
    galleryPhotoUrls: page.gallery.map((a) => landingPageApi.landingPhotoUrl(a.id)),
    showCourtsHighlight: page.courts.length > 0,
    courts: page.courts,
    differentials: page.differentials,
    testimonials: page.testimonials,
  }
}

export default function PublicLandingPage() {
  const { slug } = useParams<{ slug: string }>()
  const [page, setPage] = useState<PublicLandingPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  const { dark, toggle: toggleDark } = useLandingDarkMode()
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
    <div className="min-h-screen">
      <LandingPageView content={content} />
      <FloatingWhatsAppButton content={content} />
      <LandingDarkModeToggle dark={dark} onToggle={toggleDark} accent={content.themeColor || '#f97316'} />
    </div>
  )
}
