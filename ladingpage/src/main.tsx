import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Meta Pixel — dispara o evento "Lead" quando o visitante clica em qualquer
// link de WhatsApp (todos os CTAs). Delegação de clique: cobre todos os botões
// de uma vez, presentes e futuros, sem precisar tocar em cada componente.
declare global {
  interface Window { fbq?: (...args: unknown[]) => void }
}
document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement | null
  const link = target?.closest?.('a[href*="wa.me"], a[href*="api.whatsapp"], a[href*="whatsapp.com"]')
  if (link && typeof window.fbq === 'function') {
    window.fbq('track', 'Lead')
  }
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
