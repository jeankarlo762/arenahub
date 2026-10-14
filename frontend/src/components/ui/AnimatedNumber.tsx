import { useEffect, useRef, useState } from 'react'

interface AnimatedNumberProps {
  value: number
  /** Como mostrar o número (ex.: formatCurrency). Padrão: inteiro pt-BR. */
  format?: (n: number) => string
  /** Duração da contagem em ms. */
  duration?: number
  className?: string
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Número que "conta" do valor anterior até o novo (0 → valor ao aparecer). */
export function AnimatedNumber({ value, format = (n) => Math.round(n).toLocaleString('pt-BR'), duration = 700, className }: AnimatedNumberProps) {
  const [shown, setShown] = useState(reduceMotion() ? value : 0)
  const fromRef = useRef(shown)

  useEffect(() => {
    if (reduceMotion()) { setShown(value); fromRef.current = value; return }
    const from = fromRef.current
    if (from === value) return
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const v = from + (value - from) * eased
      setShown(v)
      fromRef.current = v
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  // Valor final exato no fim (evita 99,99 em vez de 100,00 por arredondamento).
  const display = Math.abs(shown - value) < 1e-6 ? value : shown
  return <span className={className} aria-label={format(value)}>{format(display)}</span>
}
