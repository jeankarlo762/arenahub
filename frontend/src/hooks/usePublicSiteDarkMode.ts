import { useEffect, useRef, useState } from 'react'

const STORAGE_KEY = 'landingDarkMode'

/** Modo escuro compartilhado pelas páginas públicas de uma arena (Landing
 * Page e Agendamento) — mesma chave de localStorage nas duas, então a
 * escolha feita numa persiste ao navegar pra outra (ex.: clicar num card de
 * quadra na Landing Page abre o Agendamento na mesma aba clara/escura).
 * Independente do modo escuro do painel admin (`useUIStore`, key "darkMode"):
 * quem visita essas páginas é o cliente final, não um admin logado, então o
 * padrão (sem nada salvo ainda) segue a preferência do sistema do visitante.
 * Restaura a classe "dark" do <html> ao estado anterior quando a página sai
 * de cena, pra não vazar pro resto do app numa SPA. */
export function usePublicSiteDarkMode() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved !== null) return saved === 'true'
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })

  const originalRef = useRef<boolean | null>(null)
  useEffect(() => {
    originalRef.current = document.documentElement.classList.contains('dark')
    return () => {
      if (originalRef.current !== null) document.documentElement.classList.toggle('dark', originalRef.current)
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  function toggle() {
    setDark((d) => {
      const next = !d
      localStorage.setItem(STORAGE_KEY, String(next))
      return next
    })
  }

  return { dark, toggle }
}
