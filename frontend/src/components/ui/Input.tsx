import { InputHTMLAttributes, forwardRef, ReactNode, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '../../utils/cn'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  icon?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, icon, className, id, type, ...props }, ref) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s/g, '-')
    const isPassword = type === 'password'
    const [showPassword, setShowPassword] = useState(false)

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label htmlFor={inputId} className="text-sm font-semibold text-fg">
            {label}
          </label>
        )}
        <div className="relative">
          {icon && (
            <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted">{icon}</div>
          )}
          <input
            ref={ref}
            id={inputId}
            type={isPassword ? (showPassword ? 'text' : 'password') : type}
            className={cn(
              'w-full rounded-lg border border-border bg-surface px-3 py-2 text-base text-fg shadow-card sm:text-sm',
              'placeholder:text-fg-muted/60 transition-[border-color,box-shadow] duration-200',
              'hover:border-fg-muted/40 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15',
              'disabled:cursor-not-allowed disabled:bg-surface-hover disabled:opacity-70',
              icon ? 'pl-10' : undefined,
              isPassword ? 'pr-10' : undefined,
              error ? 'border-tone-red-solid focus:border-tone-red-solid focus:ring-tone-red-solid/15' : undefined,
              className,
            )}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg transition-colors"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          )}
        </div>
        {error && <p className="anim-fade-up text-xs font-medium text-tone-red-fg">{error}</p>}
      </div>
    )
  },
)

Input.displayName = 'Input'
