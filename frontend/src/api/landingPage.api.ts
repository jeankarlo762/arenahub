import api from './axios'
import type { LandingPageAdmin, LandingPageAsset, UpdateLandingPageInput, PublicLandingPage } from '../types/landingPage'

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

export async function importLandingPageProject(file: File): Promise<LandingPageAdmin> {
  const body = new FormData()
  body.append('file', file)
  const res = await api.post<LandingPageAdmin>('/landing-page/import', body, { headers: { 'Content-Type': 'multipart/form-data' } })
  return res.data
}

export async function removeLandingPageImport(): Promise<LandingPageAdmin> {
  const res = await api.delete<LandingPageAdmin>('/landing-page/import')
  return res.data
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
