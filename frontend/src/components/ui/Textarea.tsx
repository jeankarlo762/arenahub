import { TextareaHTMLAttributes, forwardRef } from 'react'
import { cn } from '../../utils/cn'

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  error?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, className, id, ...props }, ref) => {
    const textareaId = id ?? label?.toLowerCase().replace(/\s/g, '-')

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label htmlFor={textareaId} className="text-sm font-semibold text-fg">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          rows={3}
          className={cn(
            'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg shadow-card',
            'placeholder:text-fg-muted/60 resize-none transition-[border-color,box-shadow] duration-200',
            'hover:border-fg-muted/40 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15',
            'disabled:cursor-not-allowed disabled:bg-surface-hover disabled:opacity-70',
            error && 'border-tone-red-solid focus:border-tone-red-solid focus:ring-tone-red-solid/15',
            className,
          )}
          {...props}
        />
        {error && <p className="anim-fade-up text-xs font-medium text-tone-red-fg">{error}</p>}
      </div>
    )
  },
)

Textarea.displayName = 'Textarea'
