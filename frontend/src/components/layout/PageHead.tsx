import { ReactNode } from 'react'

// Cabeçalho de página do visual Pulso: título e linha de apoio à esquerda, ações à direita.
// No celular o título já aparece no topo (Header), então aqui ele só entra do desktop para cima.
interface PageHeadProps {
  title: ReactNode
  subtitle?: ReactNode
  /** Botões e etiquetas à direita. */
  children?: ReactNode
}

export function PageHead({ title, subtitle, children }: PageHeadProps) {
  return (
    <div className="flex items-end justify-between gap-x-4 gap-y-3 flex-wrap">
      <div className="min-w-0">
        <h1 className="hidden lg:block text-2xl font-semibold tracking-tight text-fg">{title}</h1>
        {subtitle && <p className="text-sm text-fg-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2 flex-wrap">{children}</div>}
    </div>
  )
}
