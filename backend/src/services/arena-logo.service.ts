import { prisma } from '../shared/config/database'

// Logo da arena (Configurações > Geral): aparece no seletor da barra lateral. Uma por arena, guardada no
// banco (o deploy não tem disco persistente). TenantLogo não passa pelo isolamento automático do Prisma:
// o tenantId é sempre passado explicitamente, vindo do usuário autenticado.

export const MAX_LOGO_BYTES = 2 * 1024 * 1024

function invalid(message: string) {
  return Object.assign(new Error(message), { statusCode: 400 })
}

/** Identifica PNG/JPEG/WEBP pelos primeiros bytes. SVG e qualquer outra coisa são recusados de propósito. */
export function detectImageMime(b: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

export async function getLogoId(tenantId: string): Promise<string | null> {
  const logo = await prisma.tenantLogo.findUnique({ where: { tenantId }, select: { id: true } })
  return logo?.id ?? null
}

export async function setLogo(tenantId: string, base64: string): Promise<{ logoId: string }> {
  const data = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ''), 'base64')
  if (data.length === 0) throw invalid('Arquivo vazio')
  if (data.length > MAX_LOGO_BYTES) throw invalid('Imagem muito grande (máximo 2 MB)')
  const mimeType = detectImageMime(data)
  if (!mimeType) throw invalid('Formato inválido. Use JPG, PNG ou WEBP')

  // Cada envio vira um registro novo (id novo): a URL pública muda e o cache do navegador não serve a logo antiga.
  const [, created] = await prisma.$transaction([
    prisma.tenantLogo.deleteMany({ where: { tenantId } }),
    prisma.tenantLogo.create({ data: { tenantId, mimeType, size: data.length, data }, select: { id: true } }),
  ])
  return { logoId: created.id }
}

export async function removeLogo(tenantId: string): Promise<void> {
  await prisma.tenantLogo.deleteMany({ where: { tenantId } })
}

/** Bytes da logo — rota pública, o <img> não manda token. */
export async function getLogoRaw(id: string) {
  return prisma.tenantLogo.findUnique({ where: { id }, select: { mimeType: true, data: true } })
}
