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
  primary: 'bg-primary-500 text-white hover:bg-primary-600 dark:hover:bg-primary-500 focus:ring-primary-500',
  secondary: 'bg-surface text-fg border border-border hover:bg-surface-hover focus:ring-border',
  danger: 'bg-tone-red-solid text-white hover:brightness-110 focus:ring-tone-red-solid',
  ghost: 'text-fg-muted hover:bg-surface-hover focus:ring-border',
}

const sizes: Record<Size, string> = {
  sm: 'px-3 h-8 text-sm',
  md: 'px-4 h-[38px] text-sm',
  lg: 'px-6 h-[46px] text-base',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading, disabled, className, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-lg font-semibold italic transition-colors',
          'focus:outline-none focus:ring-2 focus:ring-offset-1',
          'disabled:opacity-50 disabled:cursor-not-allowed',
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
