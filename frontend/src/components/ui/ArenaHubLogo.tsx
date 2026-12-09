import logo from '../../assets/login/arenahub-logo.png'

interface ArenaHubLogoProps {
  className?: string
}

/** Logo oficial do ArenaHub (PNG com fundo branco, 195x62). */
export function ArenaHubLogo({ className = '' }: ArenaHubLogoProps) {
  return (
    <img
      src={logo}
      alt="ArenaHub"
      width={195}
      height={62}
      draggable={false}
      className={`select-none rounded-lg ${className}`}
    />
  )
}
