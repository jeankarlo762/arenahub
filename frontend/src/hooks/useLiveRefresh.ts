import { useEffect, useRef } from 'react'

interface LiveRefreshOptions {
  /** Intervalo entre consultas, em ms. `null` desliga o intervalo (mantém só foco/visibilidade). */
  interval: number | null
  /** Desliga tudo (ex.: enquanto um formulário está aberto). Padrão: true. */
  enabled?: boolean
  /** Consulta de novo quando a aba volta a ficar visível ou a janela ganha foco. Padrão: true. */
  onFocus?: boolean
}

/**
 * Mantém uma tela atualizada sozinha, sem o usuário precisar dar F5:
 * - consulta a cada `interval` ms enquanto a aba está visível;
 * - pausa quando a aba fica em segundo plano (não gasta API à toa);
 * - consulta na hora quando o usuário volta pra aba/janela.
 *
 * `refresh` deve ser silencioso (sem spinner de tela cheia), porque roda
 * por cima dos dados que já estão na tela.
 */
export function useLiveRefresh(refresh: () => unknown, { interval, enabled = true, onFocus = true }: LiveRefreshOptions) {
  // Guarda sempre a versão mais nova da função, sem reiniciar o timer a cada render.
  const fnRef = useRef(refresh)
  fnRef.current = refresh

  useEffect(() => {
    if (!enabled) return
    let timer: ReturnType<typeof setInterval> | null = null
    let last = 0
    const tick = () => {
      // Voltar pra aba dispara "visibilitychange" e "focus" juntos: uma consulta basta.
      const now = Date.now()
      if (now - last < 1000) return
      last = now
      void fnRef.current()
    }

    const start = () => {
      if (interval == null || timer) return
      timer = setInterval(tick, interval)
    }
    const stop = () => {
      if (timer) { clearInterval(timer); timer = null }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (onFocus) tick()
        start()
      } else {
        stop()
      }
    }
    const onWindowFocus = () => { if (onFocus) tick() }

    if (document.visibilityState === 'visible') start()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onWindowFocus)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onWindowFocus)
    }
  }, [interval, enabled, onFocus])
}
