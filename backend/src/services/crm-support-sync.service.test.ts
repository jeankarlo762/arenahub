import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const db = vi.hoisted(() => ({
  supportTicket: { findUnique: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() },
  supportTicketMessage: { upsert: vi.fn(), findMany: vi.fn() },
}))
vi.mock('../shared/config/database', () => ({ prisma: db }))

import { env } from '../shared/config/env'
import { syncTicket, pushTicket, syncOpenTickets } from './crm-support-sync.service'

const KEY = 'k'.repeat(40)
const fetchMock = vi.fn()
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
  Object.assign(env, { CRM_URL: 'https://crm.exemplo.com/', CRM_INBOUND_API_KEY: KEY })
})
afterEach(() => vi.unstubAllGlobals())

describe('sincronização do suporte com o CRM', () => {
  it('sem CRM_URL/chave não chama nada', async () => {
    Object.assign(env, { CRM_URL: undefined })
    await pushTicket('t1')
    await syncTicket('t1')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('envia o ticket com externalId = id local e a chave no header', async () => {
    db.supportTicket.findUnique.mockResolvedValue({
      id: 't1', tenantId: 'arena1', tenantName: 'Arena', userName: 'Zé', userEmail: 'ze@arena.com',
      title: 'Ajuda', description: 'Não consigo', attachmentBase64: null, attachmentName: null, createdAt: new Date('2026-10-18T10:00:00Z'),
    })
    fetchMock.mockResolvedValue(json(201, { id: 'crm1', created: true }))
    await pushTicket('t1')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://crm.exemplo.com/api/public/support/tickets')
    expect(init.headers['x-api-key']).toBe(KEY)
    expect(JSON.parse(init.body)).toMatchObject({ externalId: 't1', externalTenantId: 'arena1', title: 'Ajuda' })
  })

  it('envia a situação daqui junto (ticket já resolvido não entra no CRM como novo)', async () => {
    db.supportTicket.findUnique.mockResolvedValue({ id: 't1', title: 'x', description: 'y', status: 'RESOLVED', createdAt: new Date() })
    fetchMock.mockResolvedValue(json(201, { created: true }))
    await pushTicket('t1')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ status: 'RESOLVED' })
  })

  it('traz só as respostas da equipe, com id estável (idempotente) e situação traduzida', async () => {
    db.supportTicketMessage.findMany.mockResolvedValue([])
    fetchMock.mockResolvedValue(json(200, {
      status: 'WAITING_CUSTOMER',
      messages: [
        { id: 'm-arena', externalId: 'local1', authorType: 'CUSTOMER', authorName: 'Zé', body: 'oi', attachmentBase64: null, attachmentName: null, createdAt: '2026-10-18T10:00:00Z' },
        { id: 'm-staff', externalId: null, authorType: 'STAFF', authorName: 'Ana', body: 'Resolvido!', attachmentBase64: null, attachmentName: null, createdAt: '2026-10-18T11:00:00Z' },
      ],
    }))
    await syncTicket('t1')
    expect(db.supportTicketMessage.upsert).toHaveBeenCalledTimes(1)
    expect(db.supportTicketMessage.upsert.mock.calls[0][0]).toMatchObject({
      where: { id: 'crm_m-staff' },
      update: {},
      create: { id: 'crm_m-staff', ticketId: 't1', authorType: 'SUPPORT', authorName: 'Ana', body: 'Resolvido!' },
    })
    expect(db.supportTicket.updateMany).toHaveBeenCalledWith({ where: { id: 't1', NOT: { status: 'IN_PROGRESS' } }, data: { status: 'IN_PROGRESS' } })
  })

  it('reenvia só as mensagens da arena que o CRM ainda não recebeu', async () => {
    db.supportTicketMessage.findMany.mockResolvedValue([
      { id: 'local1', authorName: 'Zé', body: 'oi', createdAt: new Date() },
      { id: 'local2', authorName: 'Zé', body: 'e aí?', createdAt: new Date() },
    ])
    fetchMock
      .mockResolvedValueOnce(json(200, { status: 'OPEN', messages: [
        { id: 'm1', externalId: 'local1', authorType: 'CUSTOMER', authorName: 'Zé', body: 'oi', attachmentBase64: null, attachmentName: null, createdAt: '2026-10-18T10:00:00Z' },
      ] }))
      .mockResolvedValue(json(201, { created: true }))
    await syncTicket('t1')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ externalId: 'local2' })
  })

  it('depois de enviar mensagem nova da arena não grava a situação lida antes (o CRM acabou de reabrir o ticket)', async () => {
    db.supportTicketMessage.findMany.mockResolvedValue([{ id: 'local9', authorName: 'Zé', body: 'voltou a dar erro', createdAt: new Date() }])
    fetchMock
      .mockResolvedValueOnce(json(200, { status: 'CLOSED', messages: [] }))
      .mockResolvedValue(json(201, { created: true }))
    await syncTicket('t1')
    expect(db.supportTicket.updateMany).not.toHaveBeenCalled()
  })

  it('mensagem recusada pelo CRM (400) não trava as seguintes', async () => {
    db.supportTicketMessage.findMany.mockResolvedValue([
      { id: 'ruim', authorName: 'Zé', body: '   ', createdAt: new Date() },
      { id: 'boa', authorName: 'Zé', body: 'ok', createdAt: new Date() },
    ])
    fetchMock
      .mockResolvedValueOnce(json(200, { status: 'OPEN', messages: [] }))
      .mockResolvedValueOnce(json(400, { message: 'Mensagem vazia' }))
      .mockResolvedValueOnce(json(201, { created: true }))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await syncTicket('t1')
    spy.mockRestore()
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toMatchObject({ externalId: 'boa' })
  })

  it('ticket ainda desconhecido no CRM (404): envia ticket e mensagens da arena', async () => {
    db.supportTicket.findUnique.mockResolvedValue({ id: 't1', title: 'x', description: 'y', createdAt: new Date() })
    db.supportTicketMessage.findMany.mockResolvedValue([{ id: 'msg1', authorName: 'Zé', body: 'oi', createdAt: new Date() }])
    fetchMock
      .mockResolvedValueOnce(json(404, { message: 'Ticket não encontrado' }))
      .mockResolvedValue(json(201, { created: true }))
    await syncTicket('t1')
    const urls = fetchMock.mock.calls.map((c) => c[0])
    expect(urls).toEqual([
      'https://crm.exemplo.com/api/public/support/tickets/t1/messages',
      'https://crm.exemplo.com/api/public/support/tickets',
      'https://crm.exemplo.com/api/public/support/tickets/t1/messages',
    ])
    expect(db.supportTicketMessage.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ticketId: 't1', authorType: 'TENANT' } }))
  })

  it('a sincronização periódica nunca roda duas vezes ao mesmo tempo', async () => {
    let release: (v: unknown) => void = () => undefined
    db.supportTicket.findMany.mockReturnValueOnce(new Promise((r) => { release = r }))
    const first = syncOpenTickets()
    expect(await syncOpenTickets()).toBe(0)
    release([])
    expect(await first).toBe(0)
    expect(db.supportTicket.findMany).toHaveBeenCalledTimes(1)
  })
})
