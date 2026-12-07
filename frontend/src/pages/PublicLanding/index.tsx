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

/** Título da aba + meta tags (description, Open Graph) com o nome/foto da
 * própria arena, em vez do "ArenaHub" genérico do index.html. Restaura tudo
 * ao desmontar, mesmo padrão de useLandingThemeColor.
 *
 * Isso melhora a aba do navegador e o botão de compartilhar do próprio
 * navegador, mas NÃO é suficiente pra corrigir o card de preview quando o
 * link é colado no WhatsApp/Instagram/etc: esses apps buscam o HTML antes
 * de qualquer JS rodar (não executam React), então só veem o <title>/meta
 * genérico do index.html estático. Resolver isso de verdade exigiria
 * renderizar essas tags no servidor (SSR ou um passo de pré-renderização
 * pra cada /site/:slug) — fora do escopo desta mudança. */
function useLandingMetaTags(content: LandingSectionsContent | null) {
  const originalRef = useRef<{ title: string; tags: { el: Element; content: string | null }[] } | null>(null)

  useEffect(() => {
    const selectors = [
      'meta[name="description"]',
      'meta[property="og:title"]',
      'meta[property="og:description"]',
      'meta[property="og:image"]',
    ]
    originalRef.current = {
      title: document.title,
      tags: selectors.map((sel) => {
        const el = ensureMetaTag(sel)
        return { el, content: el.getAttribute('content') }
      }),
    }
    return () => {
      if (!originalRef.current) return
      document.title = originalRef.current.title
      originalRef.current.tags.forEach(({ el, content }) => {
        if (content === null) el.remove()
        else el.setAttribute('content', content)
      })
    }
  }, [])

  useEffect(() => {
    if (!content) return
    const title = `${content.heroTitle || content.tenantName} | ${content.tenantName}`
    document.title = title
    const description = (content.heroSubtitle || content.aboutText || '').slice(0, 160)
    ensureMetaTag('meta[name="description"]').setAttribute('content', description)
    ensureMetaTag('meta[property="og:title"]').setAttribute('content', title)
    ensureMetaTag('meta[property="og:description"]').setAttribute('content', description)
    if (content.logoPhotoUrl || content.heroPhotoUrl) {
      ensureMetaTag('meta[property="og:image"]').setAttribute('content', content.heroPhotoUrl || content.logoPhotoUrl || '')
    }
  }, [content])
}

function ensureMetaTag(selector: string): Element {
  let el = document.querySelector(selector)
  if (!el) {
    el = document.createElement('meta')
    const match = selector.match(/\[(name|property)="([^"]+)"\]/)
    if (match) el.setAttribute(match[1], match[2])
    document.head.appendChild(el)
  }
  return el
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
    shifts: page.shifts,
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
      .then((data) => {
        setPage(data)
        // 1 visita por carregamento de página — fora do .then de erro, então
        // só conta quando a página realmente existe e carregou.
        landingPageApi.trackLandingPageEvent(slug, 'VIEW')
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false))
  }, [slug])

  const content = page ? toContent(page) : null
  useLandingMetaTags(content)

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size="lg" className="text-primary-500" />
      </div>
    )
  }

  if (notFound || !page || !content) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-2 text-fg-muted dark:text-fg-muted px-4 text-center">
        <p className="text-lg font-semibold">Página não encontrada</p>
        <p className="text-sm">Esse endereço não existe ou a página ainda não foi publicada.</p>
      </div>
    )
  }

  // Site estático importado pelo admin: ocupa a tela inteira, isolado num iframe (o HTML é de terceiros; ver
  // landing-site-files.routes.ts). A visita já foi contada acima, no carregamento da página.
  if (page.mode === 'IMPORTED' && page.siteUrl) {
    return (
      <iframe
        title={page.tenantName}
        src={landingPageApi.landingSiteUrl(page.siteUrl)}
        sandbox={landingPageApi.LANDING_SITE_IFRAME_SANDBOX}
        className="fixed inset-0 w-full h-full border-0 bg-white"
      />
    )
  }

  return (
    <div className="min-h-screen landing-page-scope">
      <LandingPageView content={content} onCtaClick={() => slug && landingPageApi.trackLandingPageEvent(slug, 'CTA_CLICK')} />
      <FloatingWhatsAppButton content={content} />
      <LandingDarkModeToggle dark={dark} onToggle={toggleDark} accent={content.themeColor || '#f97316'} />
    </div>
  )
}
