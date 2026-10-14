import { SelectHTMLAttributes, forwardRef } from 'react'
import { cn } from '../../utils/cn'

interface Option {
  value: string
  label: string
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  options: Option[]
  placeholder?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, options, placeholder, className, id, ...props }, ref) => {
    const selectId = id ?? label?.toLowerCase().replace(/\s/g, '-')

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label htmlFor={selectId} className="text-sm font-semibold text-fg">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          className={cn(
            'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg shadow-card',
            'transition-[border-color,box-shadow] duration-200 hover:border-fg-muted/40 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15',
            'disabled:cursor-not-allowed disabled:bg-surface-hover disabled:opacity-70',
            error && 'border-tone-red-solid focus:border-tone-red-solid focus:ring-tone-red-solid/15',
            className,
          )}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        {error && <p className="anim-fade-up text-xs font-medium text-tone-red-fg">{error}</p>}
      </div>
    )
  },
)

Select.displayName = 'Select'
