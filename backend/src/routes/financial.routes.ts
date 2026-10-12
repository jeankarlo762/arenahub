import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import * as financialController from '../controllers/financial.controller'
import * as fixedExpenseController from '../controllers/fixed-expense.controller'
import * as financialService from '../services/financial.service'
import { financialFiltersSchema } from '../schemas/financial.schema'
import { paginationParamsSchema } from '../utils/pagination'
import { authenticate, requireAdmin, requireTenant } from '../middlewares/auth'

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
}
