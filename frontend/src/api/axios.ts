import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { takeLegacyRefreshToken, useAuthStore } from '../store/auth.store'

const baseURL = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api'

const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  // Leva o cookie da sessão (refresh token httpOnly) nas chamadas para a API.
  withCredentials: true,
})

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  // Unidade ativa escolhida no seletor da arena (ausente = todas as unidades).
  try {
    const unitId = localStorage.getItem('unitId')
    if (unitId) config.headers['x-unit-id'] = unitId
  } catch { /* sem localStorage */ }
  return config
})

let refreshing: Promise<string> | null = null

/**
 * Pede um access token novo usando o cookie httpOnly da sessão. Chamadas simultâneas esperam a mesma
 * renovação (o refresh token é trocado a cada uso, então duas renovações paralelas derrubariam a sessão).
 */
export function refreshSession(): Promise<string> {
  if (!refreshing) {
    const legacy = takeLegacyRefreshToken()
    refreshing = axios
      .post<{ accessToken: string }>(
        `${baseURL}/auth/refresh`,
        legacy ? { refreshToken: legacy } : {},
        { withCredentials: true, headers: { 'x-arenahub-session': '1' } },
      )
      .then((res) => {
        useAuthStore.getState().setAccessToken(res.data.accessToken)
        return res.data.accessToken
      })
      .finally(() => {
        refreshing = null
      })
  }
  return refreshing
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined
    if (error.response?.status !== 401 || !originalRequest || originalRequest._retry) {
      return Promise.reject(error)
    }
    originalRequest._retry = true
    try {
      const token = await refreshSession()
      originalRequest.headers.Authorization = `Bearer ${token}`
      return api(originalRequest)
    } catch (refreshError) {
      useAuthStore.getState().clearAuth()
      if (window.location.pathname !== '/login') window.location.href = '/login'
      return Promise.reject(refreshError)
    }
  },
)

export default api
