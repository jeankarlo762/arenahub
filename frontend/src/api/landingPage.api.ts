import api from './axios'
import type { ImportSiteResult, LandingMode, LandingPageAdmin, LandingPageAsset, UpdateLandingPageInput, PublicLandingPage } from '../types/landingPage'

export async function getLandingPage(): Promise<LandingPageAdmin> {
  const res = await api.get<LandingPageAdmin>('/landing-page')
  return res.data
}

export async function updateLandingPage(input: UpdateLandingPageInput): Promise<LandingPageAdmin> {
  const res = await api.put<LandingPageAdmin>('/landing-page', input)
  return res.data
}

export async function setLandingPagePublished(published: boolean): Promise<LandingPageAdmin> {
  const res = await api.put<LandingPageAdmin>('/landing-page/publish', { published })
  return res.data
}

export async function addLandingPageAsset(
  input: { kind: 'HERO' | 'GALLERY' | 'LOGO' | 'ABOUT' | 'DIFFERENTIALS'; data: string; mimeType: string },
): Promise<LandingPageAsset> {
  const res = await api.post<LandingPageAsset>('/landing-page/assets', input)
  return res.data
}

export async function removeLandingPageAsset(assetId: string): Promise<void> {
  await api.delete(`/landing-page/assets/${assetId}`)
}

export interface LandingPageStats {
  views: number
  ctaClicks: number
  days: number
}

export async function getLandingPageStats(): Promise<LandingPageStats> {
  const res = await api.get<LandingPageStats>('/landing-page/stats')
  return res.data
}

export async function exportLandingPageProject(filename: string): Promise<void> {
  const res = await api.get('/landing-page/export', { responseType: 'blob' })
  const url = window.URL.createObjectURL(res.data as Blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}

// ---------- Site importado (.zip/.html de fora) ----------

/** Endereço absoluto de um caminho servido pela API (site importado e preview). */
export function landingSiteUrl(path: string): string {
  const base = import.meta.env.VITE_API_URL ?? ''
  return `${base}${path}`
}

/** Atributo `sandbox` do iframe que exibe o site importado — sem allow-same-origin, de propósito: o HTML é de terceiros. */
export const LANDING_SITE_IFRAME_SANDBOX =
  'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-top-navigation-by-user-activation'

export const LANDING_SITE_MAX_UPLOAD_BYTES = 10 * 1024 * 1024

export async function importLandingSite(file: File): Promise<ImportSiteResult> {
  const form = new FormData()
  form.append('file', file)
  const res = await api.post<ImportSiteResult>('/landing-page/import', form, {
    headers: { 'Content-Type': undefined },
    timeout: 120_000,
  })
  return res.data
}

export async function setLandingMode(mode: LandingMode): Promise<LandingPageAdmin> {
  const res = await api.put<LandingPageAdmin>('/landing-page/mode', { mode })
  return res.data
}

export async function removeImportedLandingSite(): Promise<LandingPageAdmin> {
  const res = await api.delete<LandingPageAdmin>('/landing-page/import')
  return res.data
}

/** Endereço de visualização do site importado ANTES de publicar (token curto no caminho, vale 30 min). */
export async function getImportedSitePreviewUrl(): Promise<string> {
  const res = await api.post<{ path: string }>('/landing-page/import/preview')
  return landingSiteUrl(res.data.path)
}

// ---------- Imagens (bytes servidos pela rota pública) ----------
export function landingPhotoUrl(assetId: string): string {
  const base = import.meta.env.VITE_API_URL ?? ''
  return `${base}/api/public/landing-photos/${assetId}`
}

// ---------- Página pública ----------
export async function getPublicLandingPage(slug: string): Promise<PublicLandingPage> {
  const base = import.meta.env.VITE_API_URL ?? ''
  const res = await fetch(`${base}/api/public/site/${slug}`)
  if (!res.ok) throw Object.assign(new Error('Página não encontrada'), { status: res.status })
  return res.json()
}

// Fire-and-forget de propósito — nunca deve atrapalhar a navegação do
// visitante se a rede falhar ou demorar (ver comment no backend).
export function trackLandingPageEvent(slug: string, type: 'VIEW' | 'CTA_CLICK'): void {
  const base = import.meta.env.VITE_API_URL ?? ''
  fetch(`${base}/api/public/site/${slug}/event`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type }),
  }).catch(() => {})
}
