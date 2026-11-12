import { AsyncLocalStorage } from 'node:async_hooks'

export interface ActingUser {
  id: string
  name: string
  email: string
  role: string
}

interface TenantStore {
  tenantId: string | null
  unitId: string | null
  user: ActingUser | null
}

export const tenantStore = new AsyncLocalStorage<TenantStore>()

/**
 * Establish a fresh (empty) tenant store for the current request. Must be
 * called from an `onRequest` hook using `tenantStore.run(...)` so the context
 * reliably propagates to every async operation in the request — including the
 * Prisma middleware. (enterWith() in a preHandler does NOT propagate reliably
 * in Fastify.)
 */
export function createStore(): TenantStore {
  return { tenantId: null, unitId: null, user: null }
}

/** Set the current request's tenant. Mutates the store established at onRequest. */
export function setTenant(tenantId: string): void {
  const store = tenantStore.getStore()
  if (store) store.tenantId = tenantId
}

/** Set the current request's unit (módulo de Unidades). Ausente = sem filtro,
 *  visão agregada de todas as unidades do tenant. */
export function setUnit(unitId: string): void {
  const store = tenantStore.getStore()
  if (store) store.unitId = unitId
}

/** Set the authenticated user for the current request (used by the audit trail). */
export function setUser(user: ActingUser): void {
  const store = tenantStore.getStore()
  if (store) store.user = user
}

/** Returns the current tenant id, or undefined outside a tenant context
 *  (CRM integration routes, login, seed script). */
export function getTenantId(): string | undefined {
  return tenantStore.getStore()?.tenantId ?? undefined
}

/** Returns the current unit id, or undefined when no unit was selected for
 *  this request (single-unit tenant, or "todas as unidades" agregado). */
export function getUnitId(): string | undefined {
  return tenantStore.getStore()?.unitId ?? undefined
}

/** Returns the authenticated user for the current request, or undefined. */
export function getUser(): ActingUser | undefined {
  return tenantStore.getStore()?.user ?? undefined
}
