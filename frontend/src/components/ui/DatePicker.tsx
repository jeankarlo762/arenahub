import { forwardRef, useId } from 'react'
import { cn } from '../../utils/cn'

interface DatePickerProps {
  label?: string
  error?: string
  value?: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onChange?: (e: any) => any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onBlur?: (e: any) => any
  name?: string
  min?: string | number
  max?: string | number
  disabled?: boolean
  className?: string
  id?: string
  /** Nome lido pelo leitor de tela quando não há label visível. */
  'aria-label'?: string
}

export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(
  ({ label, error, className, min, max, disabled, id: idProp, ...props }, ref) => {
    const autoId = useId()
    const id = idProp ?? autoId

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label htmlFor={id} className="text-sm font-medium text-fg">
            {label}
          </label>
        )}
        <input
          type="date"
          ref={ref}
          id={id}
          disabled={disabled}
          min={min !== undefined ? String(min) : undefined}
          max={max !== undefined ? String(max) : undefined}
          className={cn(
            'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg',
            'transition-colors focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500',
            'disabled:bg-surface-hover disabled:cursor-not-allowed',
            '[&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-60 dark:[&::-webkit-calendar-picker-indicator]:invert',
            error && 'border-tone-red-solid focus:border-tone-red-solid focus:ring-tone-red-solid',
            className,
          )}
          {...props}
        />
        {error && <p className="text-xs text-tone-red-solid">{error}</p>}
      </div>
    )
  },
)

DatePicker.displayName = 'DatePicker'
