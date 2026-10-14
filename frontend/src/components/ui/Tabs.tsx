import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { cn } from '../../utils/cn'

interface TabItem<T extends string> {
  value: T
  label: ReactNode
  count?: number
}

interface TabsProps<T extends string> {
  tabs: TabItem<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
}

/**
 * Abas com sublinhado vermelho que desliza até a aba escolhida
 * (padrão do Grupo MK: texto em itálico, aba ativa com traço de 2px).
 */
export function Tabs<T extends string>({ tabs, value, onChange, className }: TabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLSpanElement>(null)
  const firstPaint = useRef(true)

  useLayoutEffect(() => {
    const list = listRef.current
    const bar = barRef.current
    if (!list || !bar) return
    const active = list.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!active) return
    if (firstPaint.current) bar.style.transition = 'none'
    bar.style.width = `${active.offsetWidth}px`
    bar.style.transform = `translateX(${active.offsetLeft}px)`
    if (firstPaint.current) {
      void bar.offsetWidth
      bar.style.transition = ''
      firstPaint.current = false
    }
  }, [value, tabs.length])

  return (
    <div
      ref={listRef}
      role="tablist"
      className={cn('relative flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', className)}
    >
      {tabs.map((t) => {
        const active = t.value === value
        return (
          <button
            key={t.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              'relative flex shrink-0 items-center gap-2 px-4 pb-3 pt-2 text-sm font-semibold italic transition-colors duration-200',
              active ? 'text-fg' : 'text-fg-muted hover:text-fg',
            )}
          >
            {t.label}
            {t.count != null && (
              <span
                className={cn(
                  'min-w-[1.5rem] rounded-full px-1.5 py-px text-center text-[11px] font-bold not-italic transition-colors',
                  active ? 'bg-orange-500 text-white' : 'bg-surface-hover text-fg-muted',
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        )
      })}
      <span
        ref={barRef}
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-orange-500 transition-[transform,width] duration-300 ease-out"
      />
    </div>
  )
}
