import { z } from 'zod'

// Shared page/pageSize query params for list endpoints. Optional by design:
// when neither is present the endpoint keeps returning the full array
// (see isPaginationRequested) to stay compatible with callers that haven't
// adopted pagination yet.
export const paginationParamsSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
})

export interface PaginationParams {
  page?: number
  pageSize?: number
}

export interface PaginatedResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

const DEFAULT_PAGE = 1
const DEFAULT_PAGE_SIZE = 20

/** True once the caller passed `page` and/or `pageSize` in the query. */
export function isPaginationRequested(params: PaginationParams): boolean {
  return params.page !== undefined || params.pageSize !== undefined
}

export function resolvePagination(params: PaginationParams): {
  page: number
  pageSize: number
  skip: number
  take: number
} {
  const page = params.page ?? DEFAULT_PAGE
  const pageSize = params.pageSize ?? DEFAULT_PAGE_SIZE
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize }
}
