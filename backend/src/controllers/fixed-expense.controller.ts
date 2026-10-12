import { FastifyRequest, FastifyReply } from 'fastify'
import * as fixedExpenseService from '../services/fixed-expense.service'
import {
  createFixedExpenseSchema, updateFixedExpenseSchema, listFixedExpensesQuerySchema,
} from '../schemas/fixed-expense.schema'

type IdParams = { Params: { id: string } }

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const { active } = listFixedExpensesQuerySchema.parse(request.query)
  return reply.send(await fixedExpenseService.listFixedExpenses({ active }))
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const input = createFixedExpenseSchema.parse(request.body)
  return reply.status(201).send(await fixedExpenseService.createFixedExpense(input))
}

export async function update(request: FastifyRequest<IdParams>, reply: FastifyReply) {
  const input = updateFixedExpenseSchema.parse(request.body)
  return reply.send(await fixedExpenseService.updateFixedExpense(request.params.id, input))
}

export async function remove(request: FastifyRequest<IdParams>, reply: FastifyReply) {
  await fixedExpenseService.deleteFixedExpense(request.params.id)
  return reply.status(204).send()
}
