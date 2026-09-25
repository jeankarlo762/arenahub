// Fila in-process (sem Redis/BullMQ) pra rodar classifyPresencaDigital em
// background, com concorrência limitada, sem travar a resposta de
// /leads/buscar ou /leads/import. Cache: não reprocessa lead com
// verificadoEm < CACHE_DIAS, exceto quando reverificar=true (força).
import { prisma } from '../config/database'
import { classifyPresencaDigital } from './site-classifier.service'

const CONCURRENCY = 3
const CACHE_DIAS = 30

interface QueueItem {
  id: string
  force: boolean
}

const queue: QueueItem[] = []
const queued = new Set<string>()
let running = 0

function isCacheValido(verificadoEm: Date | null): boolean {
  if (!verificadoEm) return false
  const idadeDias = (Date.now() - verificadoEm.getTime()) / (24 * 60 * 60 * 1000)
  return idadeDias < CACHE_DIAS
}

async function processOne(item: QueueItem) {
  const lead = await prisma.prospect.findUnique({ where: { id: item.id } })
  if (!lead) return
  if (!item.force && isCacheValido(lead.verificadoEm)) return

  const resultado = await classifyPresencaDigital(lead.website, lead.arenaName, lead.whatsapp)
  await prisma.prospect.update({
    where: { id: item.id },
    data: {
      statusSite: resultado.status,
      siteUrl: resultado.siteUrl,
      linksEncontrados: resultado.linksEncontrados as object,
      fonte: resultado.fonte,
      instagram: resultado.linksEncontrados.instagram ?? lead.instagram,
      verificadoEm: new Date(),
    },
  })
}

function pump() {
  while (running < CONCURRENCY && queue.length > 0) {
    const item = queue.shift() as QueueItem
    queued.delete(item.id)
    running += 1
    processOne(item)
      .catch((err) => console.error(`[site-classify-queue] falha ao classificar lead ${item.id}:`, err))
      .finally(() => {
        running -= 1
        pump()
      })
  }
}

// Enfileira um lead pra (re)classificação. `force=true` ignora o cache de 30
// dias (usado pelo botão "reverificar" da UI).
export function enqueueSiteClassify(leadId: string, force = false): void {
  if (queued.has(leadId)) return
  queued.add(leadId)
  queue.push({ id: leadId, force })
  pump()
}

export function enqueueManySiteClassify(leadIds: string[]): void {
  for (const id of leadIds) enqueueSiteClassify(id, false)
}
