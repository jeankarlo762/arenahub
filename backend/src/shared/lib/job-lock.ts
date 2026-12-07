import { prisma } from '../config/database'

// Até quanto tempo uma rotina pode segurar a trava. Passou disso, o Postgres solta a trava junto com a
// transação e outra instância pode rodar a rotina na próxima volta.
const MAX_JOB_MS = 15 * 60 * 1000

/**
 * Roda `job` só se nenhuma outra instância da API estiver rodando a mesma rotina agora.
 *
 * As rotinas (abrir comandas do dia, lembretes, mensalistas...) rodam com setInterval dentro da API.
 * Com duas instâncias, cada uma rodaria tudo, e uma comanda poderia ser aberta duas vezes. A trava é
 * um advisory lock do Postgres preso a uma transação: some sozinho se a instância cair.
 *
 * Devolve `undefined` quando outra instância está com a trava.
 */
export async function withJobLock<T>(name: string, job: () => Promise<T>): Promise<T | undefined> {
  return prisma.$transaction(
    async (tx) => {
      const [row] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtext(${`job:${name}`})) AS locked`
      if (!row?.locked) return undefined
      return job()
    },
    { maxWait: 10_000, timeout: MAX_JOB_MS },
  )
}
