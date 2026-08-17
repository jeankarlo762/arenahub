import { prisma } from '../config/database'

interface AddMessageInput {
  authorType: 'TENANT' | 'SUPPORT'
  authorName?: string | null
  body: string
  attachmentBase64?: string | null
  attachmentName?: string | null
}

// Tickets created before the chat existed carry their one-time reply in
// SupportTicket.replyText. Surface it as the opening SUPPORT message the
// first time the thread is read, instead of a one-off migration script.
async function migrateLegacyReply(ticketId: string) {
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } })
  if (!ticket?.replyText) return

  const alreadyMigrated = await prisma.supportTicketMessage.findFirst({
    where: { ticketId, authorType: 'SUPPORT' },
  })
  if (alreadyMigrated) return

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

export async function listTicketMessages(ticketId: string) {
  await migrateLegacyReply(ticketId)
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
