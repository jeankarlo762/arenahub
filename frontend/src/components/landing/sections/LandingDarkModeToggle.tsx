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
      className="fixed bottom-5 left-5 z-50 w-11 h-11 rounded-full flex items-center justify-center shadow-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#2a1f16] hover:-translate-y-0.5 hover:shadow-xl transition-all"
      style={{ color: accent }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}
