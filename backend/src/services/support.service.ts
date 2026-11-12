import { prisma } from '../shared/config/database'

interface AddMessageInput {
  authorType: 'TENANT' | 'SUPPORT'
  authorName?: string | null
  body: string
  attachmentBase64?: string | null
  attachmentName?: string | null
}

// Dados mínimos necessários pra migrar o replyText legado — quando o
// chamador já buscou o ticket (ex: support.routes.ts:getOwnTicket), passa
// esses campos pra migrateLegacyReply/listTicketMessages não buscar de novo.
interface LegacyReplySource {
  replyText: string | null
  repliedAt: Date | null
  updatedAt: Date
}

// Tickets created before the chat existed carry their one-time reply in
// SupportTicket.replyText. Surface it as the opening SUPPORT message the
// first time the thread is read, instead of a one-off migration script.
async function migrateLegacyReply(ticketId: string, preloaded?: LegacyReplySource) {
  const ticket = preloaded ?? await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: { replyText: true, repliedAt: true, updatedAt: true },
  })
  if (!ticket?.replyText) return

  const alreadyMigrated = await prisma.supportTicketMessage.findFirst({
    where: { ticketId, authorType: 'SUPPORT' },
    select: { id: true },
  })
  if (!alreadyMigrated) {
    await prisma.supportTicketMessage.create({
      data: {
        ticketId,
        authorType: 'SUPPORT',
        authorName: 'Equipe ArenaHub',
        body: ticket.replyText,
        createdAt: ticket.repliedAt ?? ticket.updatedAt,
      },
    })
  }

  // Limpa o replyText para que as próximas leituras da conversa nem entrem
  // mais neste fluxo (evita repetir a checagem acima pra sempre).
  await prisma.supportTicket.update({ where: { id: ticketId }, data: { replyText: null } })
}

export async function listTicketMessages(ticketId: string, preloaded?: LegacyReplySource) {
  await migrateLegacyReply(ticketId, preloaded)
  return prisma.supportTicketMessage.findMany({
    where: { ticketId },
    orderBy: { createdAt: 'asc' },
  })
}

export async function addTicketMessage(ticketId: string, input: AddMessageInput) {
  const message = await prisma.supportTicketMessage.create({ data: { ticketId, ...input } })

  if (input.authorType === 'TENANT') {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } })
    if (ticket && (ticket.status === 'RESOLVED' || ticket.status === 'CLOSED')) {
      await prisma.supportTicket.update({ where: { id: ticketId }, data: { status: 'OPEN' } })
    }
  }

  return message
}
