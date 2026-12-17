// Logo do Arena Hub no visual Pulso: símbolo arredondado na cor da marca, com um “A” em chevron
// e a bola, ao lado da palavra “ArenaHub”. O texto herda a cor de onde está (menu, login).
interface LogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  /** Cor do símbolo. Padrão: vermelho do Grupo MK. */
  color?: string
  className?: string
  /** Só o símbolo, sem a palavra (espaços pequenos). */
  markOnly?: boolean
}

const heights = { xs: 20, sm: 28, md: 36, lg: 48, xl: 72 }

export function MTLogo({ size = 'md', color = '#B80000', className = '', markOnly = false }: LogoProps) {
  const height = heights[size]
  return (
    <span
      role="img"
      aria-label="Arena Hub"
      className={`inline-flex items-center leading-none select-none ${className}`}
      style={{ gap: Math.round(height * 0.3) }}
    >
      <svg width={height} height={height} viewBox="0 0 48 48" aria-hidden className="shrink-0">
        <rect width="48" height="48" rx="14" fill={color} />
        <path d="M13.5 33.5 24 14l10.5 19.5" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="24" cy="33" r="3.3" fill="#fff" />
      </svg>
      {!markOnly && (
        <span className="font-bold tracking-tight" style={{ fontSize: Math.round(height * 0.62) }}>
          Arena<span className="font-light">Hub</span>
        </span>
      )}
    </span>
  )
}
