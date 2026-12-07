import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// API local: `npm run dev` e os testes e2e (`vite preview`) usam o mesmo proxy, então o front
// fala com /api na própria origem, como em produção atrás do mesmo domínio.
const apiProxy = {
  '/api': {
    target: process.env.API_PROXY_TARGET ?? 'http://localhost:3001',
    changeOrigin: true,
  },
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: apiProxy,
  },
  preview: {
    port: 4173,
    proxy: apiProxy,
  },
})
