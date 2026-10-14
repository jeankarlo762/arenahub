import { ReactNode } from 'react'
import { Button } from './Button'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  action?: {
    label: string
    onClick: () => void
  }
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="anim-fade-up flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-14 text-center">
      {icon && (
        <div className="mb-5 grid h-20 w-20 place-items-center rounded-2xl bg-primary-soft text-orange-500 [&_svg]:h-9 [&_svg]:w-9">
          {icon}
        </div>
      )}
      <h3 className="mb-1 text-base font-extrabold italic text-fg">{title}</h3>
      {description && <p className="mb-6 max-w-sm text-sm text-fg-muted">{description}</p>}
      {action && (
        <Button onClick={action.onClick} className={description ? undefined : 'mt-5'}>{action.label}</Button>
      )}
    </div>
  )
}
