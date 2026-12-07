import { SelectHTMLAttributes, forwardRef, useId } from 'react'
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
    const autoId = useId()
    const selectId = id ?? autoId

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label htmlFor={selectId} className="text-sm font-medium text-fg">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          className={cn(
            'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg',
            'transition-colors focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500',
            'disabled:bg-surface-hover disabled:cursor-not-allowed',
            error && 'border-tone-red-solid focus:border-tone-red-solid focus:ring-tone-red-solid',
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
        {error && <p className="text-xs text-tone-red-solid">{error}</p>}
      </div>
    )
  },
)

Select.displayName = 'Select'
