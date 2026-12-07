import { QueryClient } from '@tanstack/react-query'

// Cache de dados das telas (TanStack Query). Dados da arena mudam o tempo todo
// (reservas pelo link público, outra pessoa no balcão), então o cache vale por
// pouco tempo e é renovado ao voltar para a aba.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
})
