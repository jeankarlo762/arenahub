import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import * as financialController from '../controllers/financial.controller'
import * as fixedExpenseController from '../controllers/fixed-expense.controller'
import * as financialService from '../services/financial.service'
import { financialFiltersSchema } from '../schemas/financial.schema'
import { paginationParamsSchema } from '../shared/http/pagination'
import { authenticate, requireAdmin, requireTenant } from '../shared/http/auth'
import * as manualEntryService from '../services/manual-entry.service'
import { manualEntrySchema, manualEntryFiltersSchema } from '../schemas/manual-entry.schema'

const sourceSchema = z.object({ source: z.enum(['courts', 'bar', 'rentals', 'all']).optional() })

export async function financialRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireTenant)
  app.addHook('preHandler', requireAdmin)

  app.get('/summary', financialController.getSummary)
  app.get('/daily', financialController.getDaily)

  // /by-court and /transactions accept optional page/pageSize (see utils/pagination)
  // — wired inline here so pagination stays scoped to this route without touching
  // the shared controller/schema used by the other (non-paginated) financial endpoints.
  app.get('/by-court', async (request, reply) => {
    const filters = financialFiltersSchema.parse(request.query)
    const pagination = paginationParamsSchema.parse(request.query)
    return reply.send(await financialService.getRevenueByCourt({ ...filters, ...pagination }))
  })

  app.get('/by-method', financialController.getByMethod)

  app.get('/transactions', async (request, reply) => {
    const filters = financialFiltersSchema.parse(request.query)
    const { source } = sourceSchema.parse(request.query)
    const pagination = paginationParamsSchema.parse(request.query)
    return reply.send(await financialService.getTransactions({ ...filters, source, ...pagination }))
  })

  // Despesas fixas (cadastro recorrente mensal)
  app.get('/expenses', fixedExpenseController.list)
  app.post('/expenses', fixedExpenseController.create)
  app.patch('/expenses/:id', fixedExpenseController.update)
  app.delete('/expenses/:id', fixedExpenseController.remove)

  // Lançamentos manuais (receitas adicionais e despesas avulsas já ocorridas)
  app.get('/entries', async (request, reply) => {
    return reply.send(await manualEntryService.listManualEntries(manualEntryFiltersSchema.parse(request.query)))
  })
  app.post('/entries', async (request, reply) => {
    return reply.status(201).send(await manualEntryService.createManualEntry(manualEntrySchema.parse(request.body)))
  })
  app.put<{ Params: { id: string } }>('/entries/:id', async (request, reply) => {
    return reply.send(await manualEntryService.updateManualEntry(request.params.id, manualEntrySchema.parse(request.body)))
  })
  app.delete<{ Params: { id: string } }>('/entries/:id', async (request, reply) => {
    await manualEntryService.deleteManualEntry(request.params.id)
    return reply.status(204).send()
  })
}
