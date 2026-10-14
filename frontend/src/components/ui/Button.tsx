import { ButtonHTMLAttributes, forwardRef } from 'react'
import { cn } from '../../utils/cn'
import { Spinner } from './Spinner'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
type Size = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
}

const variants: Record<Variant, string> = {
  primary:
    'bg-orange-500 text-white shadow-[0_6px_16px_-8px_rgba(184,0,0,0.8)] hover:bg-orange-600 hover:shadow-[0_10px_22px_-10px_rgba(184,0,0,0.9)] focus-visible:ring-orange-400',
  secondary: 'bg-surface text-fg border border-border shadow-card hover:bg-surface-hover hover:border-fg-muted/30 focus-visible:ring-border',
  danger: 'bg-tone-red-solid text-white hover:brightness-110 focus-visible:ring-tone-red-solid',
  ghost: 'text-fg-muted hover:text-fg hover:bg-surface-hover focus-visible:ring-border',
}

const sizes: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-[13px]',
  md: 'px-4 py-2 text-sm',
  lg: 'px-6 py-3 text-base',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading, disabled, className, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          'btn-press inline-flex items-center justify-center gap-2 rounded-lg font-semibold italic',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      >
        {loading && <Spinner size="sm" />}
        {children}
      </button>
    )
  },
)

Button.displayName = 'Button'
