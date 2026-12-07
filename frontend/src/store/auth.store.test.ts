import { describe, expect, it } from 'vitest'
import { queryClient } from '../shared/lib/queryClient'
import { useAuthStore } from './auth.store'

const user = (id: string) => ({ id, name: 'Teste', email: `${id}@teste.com`, role: 'ADMIN' }) as never

describe('cache de dados e sessão', () => {
  it('sair apaga os dados em cache da arena', () => {
    useAuthStore.getState().setAuth(user('a'), 'token-a')
    queryClient.setQueryData(['courts', 'list', {}], [{ id: 'quadra-da-arena-a' }])
    useAuthStore.getState().clearAuth()
    expect(queryClient.getQueryData(['courts', 'list', {}])).toBeUndefined()
  })

  it('entrar com outra conta começa sem o cache da anterior', () => {
    useAuthStore.getState().setAuth(user('a'), 'token-a')
    queryClient.setQueryData(['courts', 'list', {}], [{ id: 'quadra-da-arena-a' }])
    useAuthStore.getState().setAuth(user('b'), 'token-b')
    expect(queryClient.getQueryData(['courts', 'list', {}])).toBeUndefined()
  })

  it('renovar o token da mesma conta mantém o cache', () => {
    useAuthStore.getState().setAuth(user('a'), 'token-a')
    queryClient.setQueryData(['courts', 'list', {}], [{ id: 'q' }])
    useAuthStore.getState().setAuth(user('a'), 'token-a2')
    expect(queryClient.getQueryData(['courts', 'list', {}])).toEqual([{ id: 'q' }])
  })
})
