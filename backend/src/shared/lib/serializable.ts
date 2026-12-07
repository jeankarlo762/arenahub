import { Prisma } from '@prisma/client'
import { prisma } from '../config/database'

const ATTEMPTS = 3

/**
 * Transação `Serializable` que tenta de novo quando o Postgres a cancela por conflito (P2034).
 *
 * Reservas usam `Serializable` para que dois clientes não fiquem com o mesmo horário. O Postgres
 * cancela uma das duas transações quando elas se cruzam, mesmo se cada uma pegou um horário diferente.
 * Antes, todo cancelamento virava "Horário já está ocupado"; agora a transação roda de novo e só
 * devolve o erro se o conflito persistir depois de três tentativas.
 */
export async function serializableTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    } catch (err) {
      if ((err as { code?: string }).code !== 'P2034' || attempt >= ATTEMPTS) throw err
      await new Promise((resolve) => setTimeout(resolve, 20 * attempt + Math.random() * 30))
    }
  }
}
