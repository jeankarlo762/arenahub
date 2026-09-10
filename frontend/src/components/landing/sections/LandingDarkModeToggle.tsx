import { Moon, Sun } from 'lucide-react'

/** Botão flutuante que liga/desliga o modo escuro da landing pública. Fica
 * no canto oposto ao WhatsApp (ver FloatingWhatsAppButton) pra não competir
 * com o CTA principal. Ícone/cor sempre no acento da arena, o "quadrado" de
 * fundo é que troca entre claro e escuro. */
export function LandingDarkModeToggle({
  dark,
  onToggle,
  accent,
}: {
  dark: boolean
  onToggle: () => void
  accent: string
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
      className="fixed bottom-5 left-5 z-50 w-[52px] h-[52px] rounded-full flex items-center justify-center hover:-translate-y-0.5 transition-all"
      style={{ color: accent, background: 'var(--lp-card)', border: '1px solid var(--lp-linha)', boxShadow: 'var(--lp-sombra)' }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}
