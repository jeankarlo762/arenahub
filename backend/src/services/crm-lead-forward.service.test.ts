import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const db = vi.hoisted(() => ({ pipelineLead: { create: vi.fn(), findMany: vi.fn(), update: vi.fn() } }))
vi.mock('../shared/config/database', () => ({ prisma: db }))

import { env } from '../shared/config/env'
import { submitSiteLead, retryPendingSiteLeads, SITE_LEAD_PENDING, SITE_LEAD_SENT } from './crm-lead-forward.service'

const KEY = 'k'.repeat(40)
const fetchMock = vi.fn()
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const lead = { contactName: 'Zé', arenaName: 'Arena do Zé', phone: '48999990000', email: 'ze@arena.com' }

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
  Object.assign(env, { CRM_URL: 'https://crm.exemplo.com', CRM_INBOUND_API_KEY: KEY })
})
afterEach(() => vi.unstubAllGlobals())

describe('leads do site', () => {
  it('entrega ao CRM na hora quando ele responde', async () => {
    fetchMock.mockResolvedValue(json(201, { id: 'crm-lead-1' }))
    expect(await submitSiteLead(lead, () => undefined)).toEqual({ id: 'crm-lead-1', queued: false })
    expect(db.pipelineLead.create).not.toHaveBeenCalled()
  })

  it('CRM fora do ar ou sem configuração: guarda o lead para reenviar, sem perder', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'))
    db.pipelineLead.create.mockResolvedValue({ id: 'local-1' })
    const log = vi.fn()
    expect(await submitSiteLead(lead, log)).toEqual({ id: 'local-1', queued: true })
    expect(log).toHaveBeenCalled()
    expect(db.pipelineLead.create.mock.calls[0][0].data).toMatchObject({ stage: SITE_LEAD_PENDING, email: 'ze@arena.com' })

    Object.assign(env, { CRM_URL: undefined })
    db.pipelineLead.create.mockResolvedValue({ id: 'local-2' })
    expect((await submitSiteLead(lead, () => undefined)).queued).toBe(true)
  })

  it('reenvia os guardados e marca como enviados; para no primeiro erro', async () => {
    db.pipelineLead.findMany.mockResolvedValue([
      { id: 'p1', ...lead, address: null },
      { id: 'p2', ...lead, address: null },
      { id: 'p3', ...lead, address: null },
    ])
    fetchMock
      .mockResolvedValueOnce(json(201, { id: 'crm-1' }))
      .mockResolvedValueOnce(json(503, { message: 'fora' }))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await retryPendingSiteLeads()).toBe(1)
    spy.mockRestore()
    expect(db.pipelineLead.update).toHaveBeenCalledTimes(1)
    expect(db.pipelineLead.update.mock.calls[0][0]).toMatchObject({ where: { id: 'p1' }, data: { stage: SITE_LEAD_SENT } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
