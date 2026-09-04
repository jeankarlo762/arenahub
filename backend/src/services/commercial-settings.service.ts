import { prisma } from '../config/database'

// Config comercial global (equipe MK) — linha única id="default", mesmo
// padrão do EmailConfig.
export async function getSettings() {
  const settings = await prisma.commercialSettings.findUnique({ where: { id: 'default' } })
  return settings ?? { id: 'default', meetDefaultLink: null }
}

export async function updateSettings(meetDefaultLink: string | null) {
  return prisma.commercialSettings.upsert({
    where: { id: 'default' },
    create: { id: 'default', meetDefaultLink },
    update: { meetDefaultLink },
  })
}

export async function listMessageTemplates() {
  return prisma.commercialMessageTemplate.findMany({ orderBy: { label: 'asc' } })
}

export async function updateMessageTemplate(key: string, label: string, body: string) {
  return prisma.commercialMessageTemplate.upsert({
    where: { key },
    create: { key, label, body },
    update: { label, body },
  })
}

// Substitui os placeholders {arena}{dono}{data}{hora}{meetLink} do template
// pelos valores reais — usado pelo botão "Copiar mensagem ao cliente" do
// calendário de entregas.
export function renderMessageTemplate(body: string, vars: Record<string, string>): string {
  return body.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match)
}
