import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import archiver from 'archiver'
import git from 'isomorphic-git'
import { prisma } from '../shared/config/database'
import { getTenantId } from '../shared/config/tenant-context'
import { env } from '../shared/config/env'

function currentTenantId(): string {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Contexto de arena ausente'), { statusCode: 403 })
  return tenantId
}

function escapeHtml(value: string | null | undefined): string {
  if (!value) return ''
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function extFor(mimeType: string): string {
  if (mimeType === 'image/png') return 'png'
  if (mimeType === 'image/webp') return 'webp'
  return 'jpg'
}

interface ExportData {
  tenantName: string
  landingSlug: string | null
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
  heroAsset: { mimeType: string; data: Buffer } | null
  gallery: { mimeType: string; data: Buffer }[]
  courts: { name: string; type: string; description: string | null }[]
}

async function loadExportData(tenantId: string): Promise<ExportData> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true, landingSlug: true, bookingSlug: true },
  })
  const landingPage = await prisma.landingPage.findUnique({
    where: { tenantId },
    include: { assets: true },
  })
  if (!tenant || !landingPage) {
    throw Object.assign(new Error('Configure a landing page antes de exportar'), { statusCode: 400 })
  }

  let courts: ExportData['courts'] = []
  if (landingPage.showCourtsHighlight) {
    courts = await prisma.court.findMany({
      where: { tenantId, active: true, deletedAt: null },
      select: { name: true, type: true, description: true },
      orderBy: { name: 'asc' },
      take: 12,
    })
  }

  const heroAssetRow = landingPage.assets.find((a) => a.kind === 'HERO')
  const galleryRows = landingPage.assets.filter((a) => a.kind === 'GALLERY')

  return {
    tenantName: tenant.name,
    landingSlug: tenant.landingSlug,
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
    heroAsset: heroAssetRow ? { mimeType: heroAssetRow.mimeType, data: heroAssetRow.data } : null,
    gallery: galleryRows.map((a) => ({ mimeType: a.mimeType, data: a.data })),
    courts,
  }
}

function buildIndexHtml(data: ExportData, heroFile: string | null, galleryFiles: string[]): string {
  const title = escapeHtml(data.heroTitle || data.tenantName)
  const subtitle = escapeHtml(data.heroSubtitle)
  const about = escapeHtml(data.aboutText).replace(/\n/g, '<br>')
  const ctaLabel = escapeHtml(data.ctaLabel || 'Reservar horário')
  const ctaUrl = data.bookingSlug
    ? `${env.FRONTEND_URL.replace(/\/$/, '')}/agendamento/${data.bookingSlug}`
    : null

  const heroBlock = heroFile
    ? `<img class="hero-image" src="${heroFile}" alt="${title}">`
    : ''

  const galleryBlock = galleryFiles.length > 0
    ? `<section class="gallery">
        <h2>Galeria</h2>
        <div class="gallery-grid">
          ${galleryFiles.map((f) => `<img src="${f}" alt="${title}">`).join('\n          ')}
        </div>
      </section>`
    : ''

  const courtsBlock = data.courts.length > 0
    ? `<section class="courts">
        <h2>Nossas quadras</h2>
        <div class="courts-grid">
          ${data.courts.map((c) => `
          <div class="court-card">
            <h3>${escapeHtml(c.name)}</h3>
            <p class="court-type">${escapeHtml(c.type)}</p>
            ${c.description ? `<p>${escapeHtml(c.description)}</p>` : ''}
          </div>`).join('\n')}
        </div>
      </section>`
    : ''

  const contactLines = [
    data.address ? `<p>📍 ${escapeHtml(data.address)}</p>` : '',
    data.contactPhone ? `<p>📞 ${escapeHtml(data.contactPhone)}</p>` : '',
    data.contactEmail ? `<p>✉️ ${escapeHtml(data.contactEmail)}</p>` : '',
    data.whatsapp ? `<p><a href="https://wa.me/${data.whatsapp.replace(/\D/g, '')}" target="_blank" rel="noreferrer">WhatsApp</a></p>` : '',
    data.instagram ? `<p><a href="https://instagram.com/${escapeHtml(data.instagram).replace('@', '')}" target="_blank" rel="noreferrer">Instagram</a></p>` : '',
  ].filter(Boolean).join('\n        ')

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <header class="hero">
    ${heroBlock}
    <div class="hero-content">
      <h1>${title}</h1>
      ${subtitle ? `<p class="hero-subtitle">${subtitle}</p>` : ''}
      ${ctaUrl ? `<a class="cta-button" href="${ctaUrl}" target="_blank" rel="noreferrer">${ctaLabel}</a>` : ''}
    </div>
  </header>

  ${about ? `<section class="about"><h2>Sobre</h2><p>${about}</p></section>` : ''}

  ${courtsBlock}

  ${galleryBlock}

  <section class="contact">
    <h2>Contato</h2>
    ${contactLines || '<p>—</p>'}
  </section>

  <footer>
    <p>Gerado a partir do ArenaHub — exportação estática, sem dependência de servidor.</p>
  </footer>
</body>
</html>
`
}

function buildStylesCss(themeColor: string | null): string {
  const accent = themeColor || '#f97316'
  return `:root {
  --accent: ${accent};
  --ink: #1c1a16;
  --ink-soft: #55503f;
  --bg: #ffffff;
  --bg-soft: #f5f3ee;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--ink);
  background: var(--bg);
  line-height: 1.6;
}
.hero {
  position: relative;
  padding: 96px 24px;
  text-align: center;
  background: var(--bg-soft);
  overflow: hidden;
}
.hero-image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.35;
}
.hero-content { position: relative; max-width: 720px; margin: 0 auto; }
.hero h1 { font-size: clamp(28px, 5vw, 48px); margin: 0 0 12px; }
.hero-subtitle { font-size: 18px; color: var(--ink-soft); margin: 0 0 24px; }
.cta-button {
  display: inline-block;
  background: var(--accent);
  color: #fff;
  text-decoration: none;
  font-weight: 600;
  padding: 14px 28px;
  border-radius: 999px;
}
section { max-width: 960px; margin: 0 auto; padding: 56px 24px; }
section h2 { font-size: 26px; margin-bottom: 20px; }
.courts-grid, .gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}
.court-card {
  border: 1px solid #e7e2d5;
  border-radius: 12px;
  padding: 18px;
}
.court-type { color: var(--accent); font-weight: 600; font-size: 13px; text-transform: uppercase; }
.gallery-grid img {
  width: 100%;
  aspect-ratio: 4/3;
  object-fit: cover;
  border-radius: 12px;
}
.contact p { margin: 6px 0; }
.contact a { color: var(--accent); }
footer { text-align: center; padding: 32px 24px; color: var(--ink-soft); font-size: 13px; }
`
}

function buildReadme(tenantName: string): string {
  return `# Landing page — ${tenantName}

Exportação estática gerada pelo ArenaHub. Este projeto não precisa de build
nem de servidor: abra \`index.html\` diretamente no navegador ou hospede a
pasta inteira em qualquer serviço de arquivos estáticos (Netlify, Vercel,
GitHub Pages, um servidor próprio, etc.).

Estrutura:
- \`index.html\` — a página
- \`styles.css\` — estilos
- \`assets/\` — imagens

Um repositório git já foi inicializado nesta pasta, com o conteúdo exportado
já commitado — use \`git remote add origin <seu-repositorio>\` e \`git push\`
para publicar onde quiser.
`
}

async function addAllFiles(rootDir: string, currentDir: string): Promise<void> {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.name === '.git') continue
    const full = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      await addAllFiles(rootDir, full)
    } else {
      const rel = path.relative(rootDir, full).split(path.sep).join('/')
      await git.add({ fs, dir: rootDir, filepath: rel })
    }
  }
}

function zipDirectory(dir: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const archive = archiver('zip', { zlib: { level: 9 } })
    const chunks: Buffer[] = []
    archive.on('data', (chunk: Buffer) => chunks.push(chunk))
    archive.on('warning', () => { /* ignore stat warnings */ })
    archive.on('error', (err: Error) => reject(err))
    archive.on('end', () => resolve(Buffer.concat(chunks)))
    archive.directory(dir, false)
    void archive.finalize()
  })
}

export async function exportLandingPageZip(): Promise<{ buffer: Buffer; filename: string }> {
  const tenantId = currentTenantId()
  const data = await loadExportData(tenantId)

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'landing-export-'))
  try {
    fs.mkdirSync(path.join(tmpDir, 'assets'))

    let heroFile: string | null = null
    if (data.heroAsset) {
      heroFile = `assets/hero.${extFor(data.heroAsset.mimeType)}`
      fs.writeFileSync(path.join(tmpDir, heroFile), data.heroAsset.data)
    }
    const galleryFiles = data.gallery.map((asset, i) => {
      const file = `assets/gallery-${i + 1}.${extFor(asset.mimeType)}`
      fs.writeFileSync(path.join(tmpDir, file), asset.data)
      return file
    })

    fs.writeFileSync(path.join(tmpDir, 'index.html'), buildIndexHtml(data, heroFile, galleryFiles))
    fs.writeFileSync(path.join(tmpDir, 'styles.css'), buildStylesCss(data.themeColor))
    fs.writeFileSync(path.join(tmpDir, 'README.md'), buildReadme(data.tenantName))

    await git.init({ fs, dir: tmpDir, defaultBranch: 'main' })
    await addAllFiles(tmpDir, tmpDir)
    await git.commit({
      fs,
      dir: tmpDir,
      message: 'Export inicial da landing page',
      author: { name: 'ArenaHub', email: 'export@arenahub.local' },
    })

    const buffer = await zipDirectory(tmpDir)
    const filename = `landing-page-${data.landingSlug ?? 'arena'}.zip`
    return { buffer, filename }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}
