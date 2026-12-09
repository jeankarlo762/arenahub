interface ArenaHubLogoProps {
  className?: string
}

/** Marca do ArenaHub: ícone vermelho com "A" estilizado + wordmark. */
export function ArenaHubLogo({ className = '' }: ArenaHubLogoProps) {
  return (
    <div role="img" aria-label="ArenaHub" className={`flex items-center gap-3 select-none ${className}`}>
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden>
        <rect width="44" height="44" rx="12" fill="#b80000" />
        <path d="M22 9 33 33h-6.2L22 22.2 17.2 33H11L22 9Z" fill="#fff" />
        <path d="M17.5 28.5h9" stroke="#b80000" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span className="text-[28px] leading-none tracking-[-0.02em] text-fg">
        <span className="font-bold">Arena</span>
        <span className="font-normal">Hub</span>
      </span>
    </div>
  )
}
