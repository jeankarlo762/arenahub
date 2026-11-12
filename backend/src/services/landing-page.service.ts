import { prisma } from '../shared/config/database'
import { getTenantId } from '../shared/config/tenant-context'
import { UpdateLandingPageInput, AddLandingPageAssetInput } from '../schemas/landing-page.schema'
import { getActiveShifts } from './shift.service'

// Mesmos limites já validados em court.service.ts (fotos guardadas como bytea
// no Postgres — o deploy não tem disco persistente).
export const MAX_GALLERY_PHOTOS = 8
export const MAX_ASSET_BYTES = 3 * 1024 * 1024
const ALLOWED_ASSET_MIME = ['image/jpeg', 'image/png', 'image/webp']

// Onde os arquivos do site importado são servidos (rotas públicas, ver
// landing-site-files.routes.ts). O prefixo /api/public vem do registro em routes/index.ts.
export const PUBLIC_SITE_FILES_PATH = '/api/public/site-files'
export const PUBLIC_SITE_PREVIEW_PATH = '/api/public/site-preview'

function currentTenantId(): string {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Contexto de arena ausente'), { statusCode: 403 })
  return tenantId
}

/** Parse seguro de listas guardadas como JSON em coluna String (mesmo padrão
 * de Tenant.modulesConfig) — nunca quebra a resposta se vier nulo/inválido. */
function parseListField<T>(json: string | null): T[] {
  if (!json) return []
  try {
    const parsed = JSON.parse(json)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/** Cria a linha da landing page na primeira vez que o ADMIN abre o editor. */
export async function getOrCreateLandingPage(tenantId: string) {
  const existing = await prisma.landingPage.findUnique({
    where: { tenantId },
    include: { assets: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] } },
  })
  if (existing) return existing

  return prisma.landingPage.create({
    data: { tenantId },
    include: { assets: true },
  })
}

/** Painel do ADMIN — landing page + slug/bookingSlug do tenant (pra montar o CTA). */
export async function getLandingPageForAdmin() {
  const tenantId = currentTenantId()
  const [landingPage, tenant] = await Promise.all([
    getOrCreateLandingPage(tenantId),
    prisma.tenant.findUnique({ where: { id: tenantId }, select: { landingSlug: true, bookingSlug: true, name: true } }),
  ])
  const { differentialsJson, testimonialsJson, importedEntry, importedName, importedAt, ...rest } = landingPage

  // Resumo do site importado (sem os bytes dos arquivos).
  let importedSite: { name: string | null; entry: string; fileCount: number; totalBytes: number; importedAt: Date | null } | null = null
  if (importedEntry) {
    const totals = await prisma.landingSiteFile.aggregate({
      where: { landingPageId: landingPage.id },
      _count: { _all: true },
      _sum: { size: true },
    })
    importedSite = { name: importedName, entry: importedEntry, fileCount: totals._count._all, totalBytes: totals._sum.size ?? 0, importedAt }
  }

  return {
    ...rest,
    importedSite,
    differentials: parseListField<{ title: string; description: string }>(differentialsJson),
    testimonials: parseListField<{ text: string; author: string }>(testimonialsJson),
    landingSlug: tenant?.landingSlug ?? null,
    bookingSlug: tenant?.bookingSlug ?? null,
    tenantName: tenant?.name ?? '',
  }
}

export async function updateLandingPageContent(input: UpdateLandingPageInput) {
  const tenantId = currentTenantId()
  const { landingSlug, differentials, testimonials, ...content } = input

  if (landingSlug !== undefined) {
    try {
      await prisma.tenant.update({ where: { id: tenantId }, data: { landingSlug: landingSlug || null } })
    } catch (err: unknown) {
      const e = err as { code?: string }
      if (e.code === 'P2002') {
        throw Object.assign(new Error('Este endereço já está em uso por outra arena'), { statusCode: 409 })
      }
      throw err
    }
  }

  await getOrCreateLandingPage(tenantId)
  const emailValue = content.contactEmail === '' ? null : content.contactEmail
  await prisma.landingPage.update({
    where: { tenantId },
    data: {
      ...content,
      contactEmail: emailValue,
      ...(differentials !== undefined ? { differentialsJson: JSON.stringify(differentials) } : {}),
      ...(testimonials !== undefined ? { testimonialsJson: JSON.stringify(testimonials) } : {}),
    },
  })

  return getLandingPageForAdmin()
}

export async function setPublished(published: boolean) {
  const tenantId = currentTenantId()
  if (published) {
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { landingSlug: true } })
    if (!tenant?.landingSlug) {
      throw Object.assign(new Error('Defina um endereço (slug) antes de publicar'), { statusCode: 400 })
    }
  }
  await getOrCreateLandingPage(tenantId)
  await prisma.landingPage.update({ where: { tenantId }, data: { published } })
  return getLandingPageForAdmin()
}

export async function addAsset(input: AddLandingPageAssetInput) {
  const tenantId = currentTenantId()
  const landingPage = await getOrCreateLandingPage(tenantId)

  if (!ALLOWED_ASSET_MIME.includes(input.mimeType)) {
    throw Object.assign(new Error('Formato inválido. Use JPG, PNG ou WEBP'), { statusCode: 400 })
  }
  const buffer = Buffer.from(input.data, 'base64')
  if (buffer.length === 0) {
    throw Object.assign(new Error('Arquivo vazio'), { statusCode: 400 })
  }
  if (buffer.length > MAX_ASSET_BYTES) {
    throw Object.assign(new Error('Imagem muito grande (máximo 3 MB)'), { statusCode: 400 })
  }

  if (input.kind === 'HERO' || input.kind === 'LOGO' || input.kind === 'ABOUT' || input.kind === 'DIFFERENTIALS') {
    // Só uma imagem por slot (capa/logo/sobre/diferenciais) — substitui a anterior.
    await prisma.landingPageAsset.deleteMany({ where: { landingPageId: landingPage.id, kind: input.kind } })
  } else {
    const count = await prisma.landingPageAsset.count({ where: { landingPageId: landingPage.id, kind: 'GALLERY' } })
    if (count >= MAX_GALLERY_PHOTOS) {
      throw Object.assign(new Error(`Limite de ${MAX_GALLERY_PHOTOS} fotos na galeria atingido`), { statusCode: 409 })
    }
  }

  const sortOrder = input.kind === 'GALLERY'
    ? await prisma.landingPageAsset.count({ where: { landingPageId: landingPage.id, kind: 'GALLERY' } })
    : 0

  return prisma.landingPageAsset.create({
    data: { landingPageId: landingPage.id, kind: input.kind, mimeType: input.mimeType, data: buffer, sortOrder },
    select: { id: true, kind: true, mimeType: true, sortOrder: true, createdAt: true },
  })
}

export async function removeAsset(assetId: string) {
  const tenantId = currentTenantId()
  const landingPage = await getOrCreateLandingPage(tenantId)
  const deleted = await prisma.landingPageAsset.deleteMany({ where: { id: assetId, landingPageId: landingPage.id } })
  if (deleted.count === 0) {
    throw Object.assign(new Error('Imagem não encontrada'), { statusCode: 404 })
  }
}

/** Bytes da imagem — rota pública, sem contexto de tenant. */
export async function getAssetRaw(assetId: string) {
  return prisma.landingPageAsset.findUnique({ where: { id: assetId }, select: { mimeType: true, data: true } })
}

/**
 * Conteúdo público de /site/:slug — só devolve algo se a página estiver
 * publicada e o tenant ativo. Junta as quadras em destaque ao vivo quando
 * showCourtsHighlight está ligado, sem duplicar esse dado na landing page.
 */
export async function getPublicLandingPage(slug: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { landingSlug: slug },
    select: { id: true, name: true, active: true, bookingSlug: true },
  })
  if (!tenant || !tenant.active) return null

  const landingPage = await prisma.landingPage.findUnique({
    where: { tenantId: tenant.id },
    include: { assets: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] } },
  })
  if (!landingPage || !landingPage.published) return null

  // Horário de funcionamento por dia da semana foi removido do sistema — a
  // arena agora fica sempre aberta, todos os dias, dentro dos Turnos ativos
  // (Configurações → Horários). A landing page mostra esses turnos direto.
  const shifts = (await getActiveShifts(tenant.id))
    .map((s) => ({ key: s.key, name: s.name, startTime: s.startTime, endTime: s.endTime }))
    .sort((a, b) => a.startTime.localeCompare(b.startTime))

  let courts: { id: string; name: string; type: string; description: string | null; photoId: string | null; pricePerSlot: number | null }[] = []
  if (landingPage.showCourtsHighlight) {
    const activeCourts = await prisma.court.findMany({
      where: { tenantId: tenant.id, active: true, deletedAt: null },
      select: {
        id: true, name: true, type: true, description: true, pricePerSlot: true,
        photos: { select: { id: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], take: 1 },
      },
      orderBy: { name: 'asc' },
      take: 12,
    })
    courts = activeCourts.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      description: c.description,
      photoId: c.photos[0]?.id ?? null,
      pricePerSlot: c.pricePerSlot ? Number(c.pricePerSlot) : null,
    }))
  }

  const assetOfKind = (kind: string) => {
    const asset = landingPage.assets.find((a) => a.kind === kind)
    return asset ? { id: asset.id } : null
  }

  // IMPORTED sem arquivo de entrada não é servível: cai no editor em vez de mostrar uma página em branco.
  const imported = landingPage.mode === 'IMPORTED' && !!landingPage.importedEntry

  return {
    mode: imported ? ('IMPORTED' as const) : ('BUILDER' as const),
    // Endereço (relativo à API) do site importado, embutido num iframe pelo front. O resto do payload continua
    // sendo devolvido porque o frontend/server.mjs usam título, subtítulo e imagem para o preview de link.
    siteUrl: imported ? `${PUBLIC_SITE_FILES_PATH}/${encodeURIComponent(slug)}/` : null,
    tenantName: tenant.name,
    bookingSlug: tenant.bookingSlug,
    heroTitle: landingPage.heroTitle,
    heroSubtitle: landingPage.heroSubtitle,
    aboutText: landingPage.aboutText,
    themeColor: landingPage.themeColor,
    ctaLabel: landingPage.ctaLabel,
    contactPhone: landingPage.contactPhone,
    contactEmail: landingPage.contactEmail,
    instagram: landingPage.instagram,
    whatsapp: landingPage.whatsapp,
    address: landingPage.address,
    hero: assetOfKind('HERO'),
    logo: assetOfKind('LOGO'),
    aboutPhoto: assetOfKind('ABOUT'),
    differentialsPhoto: assetOfKind('DIFFERENTIALS'),
    gallery: landingPage.assets.filter((a) => a.kind === 'GALLERY').map((a) => ({ id: a.id })),
    courts,
    differentials: parseListField<{ title: string; description: string }>(landingPage.differentialsJson),
    testimonials: parseListField<{ text: string; author: string }>(landingPage.testimonialsJson),
    shifts,
  }
}

/** Grava 1 evento (visita ou clique no CTA) pro dono da arena acompanhar.
 * Resolve o slug pro tenantId sem expor o `id` interno pro cliente público —
 * mesma checagem de tenant ativo da página pública (não conta evento de
 * arena desativada). Retorna false quando o slug não corresponde a nada,
 * pra rota devolver 404 em vez de gravar lixo. */
export async function recordLandingPageEvent(slug: string, type: 'VIEW' | 'CTA_CLICK'): Promise<boolean> {
  const tenant = await prisma.tenant.findUnique({ where: { landingSlug: slug }, select: { id: true, active: true } })
  if (!tenant || !tenant.active) return false
  await prisma.landingPageEvent.create({ data: { tenantId: tenant.id, type } })
  return true
}

/** Contagem de visitas/cliques dos últimos `days` dias — exibido no editor
 * (painel do admin) pra dar alguma noção de tráfego sem precisar de
 * ferramenta externa (Analytics etc.). */
export async function getLandingPageStats(days = 30) {
  const tenantId = currentTenantId()
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
  const [views, ctaClicks] = await Promise.all([
    prisma.landingPageEvent.count({ where: { tenantId, type: 'VIEW', createdAt: { gte: since } } }),
    prisma.landingPageEvent.count({ where: { tenantId, type: 'CTA_CLICK', createdAt: { gte: since } } }),
  ])
  return { views, ctaClicks, days }
}
