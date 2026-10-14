import { useEffect, useRef, useState, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../utils/cn'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  /** Ícones/ações compactas exibidas no cabeçalho, antes do botão de fechar. */
  headerActions?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}

const sizes = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
}

// Tempo da animação de saída (igual ao `animate-scale-out` do Tailwind).
const EXIT_MS = 180

export function Modal({ open, onClose, title, children, footer, headerActions, size = 'md' }: ModalProps) {
  // Continua montado por alguns ms depois de `open` virar false, pra animar a saída.
  const [mounted, setMounted] = useState(open)
  const [closing, setClosing] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  // Durante a saída, mostra o último conteúdo de quando estava aberto. Muitas
  // telas zeram o item selecionado junto com o fechar (open={!!selecionado});
  // sem isso o conteúdo renderizaria com dado vazio no meio da animação.
  const snapshot = useRef({ title, children, footer, headerActions })
  if (open) snapshot.current = { title, children, footer, headerActions }
  const view = open ? { title, children, footer, headerActions } : snapshot.current

  useEffect(() => {
    if (open) {
      setMounted(true)
      setClosing(false)
      return
    }
    if (!mounted) return
    setClosing(true)
    const t = window.setTimeout(() => { setMounted(false); setClosing(false) }, EXIT_MS)
    return () => window.clearTimeout(t)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  // Leva o foco para dentro do modal ao abrir (teclado e leitor de tela) e
  // devolve para onde estava ao fechar.
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true })
    return () => { previous?.focus?.({ preventScroll: true }) }
  }, [open])

  if (!mounted) return null

  return createPortal(
    <div
      className="mk-app fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={view.title}
    >
      <div
        className={cn(
          'absolute inset-0 bg-overlay/55 backdrop-blur-[3px]',
          closing ? 'animate-[fade-in_180ms_ease-in_reverse_both]' : 'animate-fade-in',
        )}
        onClick={closing ? undefined : onClose}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-border bg-surface shadow-pop outline-none sm:max-h-[90vh] sm:rounded-2xl',
          sizes[size],
          closing ? 'animate-scale-out' : 'animate-scale-in',
        )}
      >
        {/* Alça de arrastar (visual) no celular, onde o modal sobe de baixo */}
        <span className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border sm:hidden" aria-hidden />
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <h2 className="text-lg font-extrabold italic tracking-tight text-fg">{view.title}</h2>
          <div className="flex items-center gap-1">
            {view.headerActions}
            <button
              onClick={onClose}
              aria-label="Fechar"
              className="btn-press rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">{view.children}</div>

        {view.footer && (
          <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border bg-surface-hover/40 px-5 py-4 sm:rounded-b-2xl sm:px-6">
            {view.footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
