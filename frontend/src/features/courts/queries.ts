import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getCourtsOccupancy, listCourts } from './api'

type CourtListParams = { active?: boolean; type?: string }

export const courtKeys = {
  all: ['courts'] as const,
  list: (params?: CourtListParams) => ['courts', 'list', params ?? {}] as const,
  occupancy: () => ['courts', 'occupancy'] as const,
}

/** Lista de quadras da arena, compartilhada entre as telas (busca uma vez e reaproveita). */
export function useCourts(params?: CourtListParams) {
  return useQuery({ queryKey: courtKeys.list(params), queryFn: () => listCourts(params) })
}

/** Quem está jogando agora em cada quadra; atualiza a cada minuto. */
export function useCourtsOccupancy() {
  return useQuery({
    queryKey: courtKeys.occupancy(),
    queryFn: async () => {
      const data = await getCourtsOccupancy()
      return Object.fromEntries(data.map((item) => [item.courtId, item.booking]))
    },
    refetchInterval: 60_000,
  })
}

/** Depois de criar, editar ou desativar uma quadra: todas as telas recarregam a lista. */
export function useInvalidateCourts() {
  const queryClient = useQueryClient()
  return useCallback(() => queryClient.invalidateQueries({ queryKey: courtKeys.all }), [queryClient])
}
