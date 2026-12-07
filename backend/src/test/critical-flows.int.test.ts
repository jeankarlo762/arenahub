import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../app'
import { prisma } from '../shared/config/database'
import { createArena } from './fixtures'

// Fluxos que, se quebrarem, custam dinheiro ou vazam dados: login, isolamento entre arenas,
// reserva sem horário duplicado e link público. Rodam contra um Postgres de verdade.

let app: FastifyInstance
let a: Awaited<ReturnType<typeof createArena>>
let b: Awaited<ReturnType<typeof createArena>>
let tokenA: string
let tokenB: string

async function login(email: string, password: string) {
  return app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } })
}

function nextWeekday(): string {
  const d = new Date(Date.now() + 7 * 24 * 3600 * 1000)
  return d.toISOString().slice(0, 10)
}

beforeAll(async () => {
  app = await buildApp()
  a = await createArena('a')
  b = await createArena('b')
  tokenA = (await login(a.user.email, a.password)).json().accessToken
  tokenB = (await login(b.user.email, b.password)).json().accessToken
})

afterAll(async () => {
  await app.close()
  await prisma.$disconnect()
})

describe('login', () => {
  it('entra com a senha certa e recusa a errada', async () => {
    expect(tokenA).toBeTruthy()
    const wrong = await login(a.user.email, 'senha-errada')
    expect(wrong.statusCode).toBe(401)
  })
})

describe('sessão em cookie httpOnly', () => {
  function sessionCookie(res: { cookies: { name: string; value: string; httpOnly?: boolean; sameSite?: string; path?: string }[] }) {
    return res.cookies.find((c) => c.name === 'arenahub_rt')
  }

  it('o login grava o refresh token num cookie httpOnly e não o devolve no corpo', async () => {
    const res = await login(a.user.email, a.password)
    expect(res.statusCode).toBe(200)
    expect(res.json().refreshToken).toBeUndefined()
    const c = sessionCookie(res)
    expect(c?.httpOnly).toBe(true)
    expect(c?.sameSite).toBe('Strict')
    expect(c?.path).toBe('/api/auth')
  })

  it('renova com o cookie + cabeçalho, e recusa o cookie sem o cabeçalho (CSRF)', async () => {
    const c = sessionCookie(await login(a.user.email, a.password))!
    const semCabecalho = await app.inject({ method: 'POST', url: '/api/auth/refresh', cookies: { arenahub_rt: c.value } })
    expect(semCabecalho.statusCode).toBe(401)
    const ok = await app.inject({ method: 'POST', url: '/api/auth/refresh', cookies: { arenahub_rt: c.value }, headers: { 'x-arenahub-session': '1' } })
    expect(ok.statusCode).toBe(200)
    expect(ok.json().accessToken).toBeTruthy()
    // O token antigo é trocado a cada renovação: reusar o mesmo cookie falha.
    const reuso = await app.inject({ method: 'POST', url: '/api/auth/refresh', cookies: { arenahub_rt: c.value }, headers: { 'x-arenahub-session': '1' } })
    expect(reuso.statusCode).toBe(401)
  })

  it('sair invalida a sessão e apaga o cookie', async () => {
    const c = sessionCookie(await login(a.user.email, a.password))!
    const out = await app.inject({ method: 'POST', url: '/api/auth/logout', cookies: { arenahub_rt: c.value }, headers: { 'x-arenahub-session': '1' } })
    expect(out.statusCode).toBe(200)
    expect(sessionCookie(out)?.value).toBe('')
    const depois = await app.inject({ method: 'POST', url: '/api/auth/refresh', cookies: { arenahub_rt: c.value }, headers: { 'x-arenahub-session': '1' } })
    expect(depois.statusCode).toBe(401)
  })
})

describe('isolamento entre arenas', () => {
  it('a arena B não vê a quadra da arena A na lista', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/courts', headers: { authorization: `Bearer ${tokenB}` } })
    expect(res.statusCode).toBe(200)
    expect(JSON.stringify(res.json())).not.toContain(a.court.id)
  })

  it('a arena B não lê nem altera a quadra da arena A pelo id', async () => {
    const auth = { authorization: `Bearer ${tokenB}` }
    const get = await app.inject({ method: 'GET', url: `/api/courts/${a.court.id}`, headers: auth })
    expect(get.statusCode).toBe(404)
    const put = await app.inject({ method: 'PUT', url: `/api/courts/${a.court.id}`, headers: auth, payload: { name: 'Invadida' } })
    expect(put.statusCode).toBe(404)
    const court = await prisma.court.findUnique({ where: { id: a.court.id } })
    expect(court?.name).toBe('Quadra a')
  })
})

describe('reserva', () => {
  const booking = (startTime: string, endTime: string) => ({
    courtId: '', customerName: 'Cliente Teste', customerPhone: '11987654321', date: nextWeekday(), startTime, endTime, totalPrice: 100,
  })

  it('duas reservas simultâneas no mesmo horário: só uma entra', async () => {
    const payload = { ...booking('10:00', '11:00'), courtId: a.court.id }
    const auth = { authorization: `Bearer ${tokenA}` }
    const [r1, r2] = await Promise.all([
      app.inject({ method: 'POST', url: '/api/bookings', headers: auth, payload }),
      app.inject({ method: 'POST', url: '/api/bookings', headers: auth, payload }),
    ])
    expect([r1.statusCode, r2.statusCode].sort()).toEqual([201, 409])
    const count = await prisma.booking.count({ where: { courtId: a.court.id, startTime: '10:00', status: { not: 'CANCELLED' } } })
    expect(count).toBe(1)
  })

  // A corrida falhava de forma intermitente (a API respondia 201 para uma
  // reserva que o COMMIT desfazia), então repete algumas rodadas.
  it('corrida repetida: nunca responde 201 sem gravar a reserva', async () => {
    const auth = { authorization: `Bearer ${tokenA}` }
    for (const hour of [14, 15, 16, 17, 18]) {
      const payload = { ...booking(`${hour}:00`, `${hour + 1}:00`), courtId: a.court.id }
      const results = await Promise.all(
        [1, 2, 3].map(() => app.inject({ method: 'POST', url: '/api/bookings', headers: auth, payload })),
      )
      const created = results.filter((r) => r.statusCode === 201).length
      const count = await prisma.booking.count({ where: { courtId: a.court.id, startTime: `${hour}:00`, status: { not: 'CANCELLED' } } })
      expect(created).toBe(1)
      expect(count).toBe(1)
    }
  })

  it('a arena B não reserva na quadra da arena A', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/bookings', headers: { authorization: `Bearer ${tokenB}` },
      payload: { ...booking('12:00', '13:00'), courtId: a.court.id },
    })
    expect(res.statusCode).toBeGreaterThanOrEqual(400)
    expect(await prisma.booking.count({ where: { courtId: a.court.id, startTime: '12:00' } })).toBe(0)
  })
})

describe('link público', () => {
  it('mostra a arena pelo slug sem login', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/public/booking/${a.tenant.bookingSlug}` })
    expect(res.statusCode).toBe(200)
    expect(JSON.stringify(res.json())).toContain('Quadra a')
    expect(JSON.stringify(res.json())).not.toContain('Quadra b')
  })
})
