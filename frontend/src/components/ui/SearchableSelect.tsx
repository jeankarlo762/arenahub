import { useState, useRef, useEffect } from 'react'
import { Search, X, ChevronDown } from 'lucide-react'

export interface SearchableSelectOption {
  value: string
  label: string
  sub?: string
}

interface SearchableSelectProps {
  options: SearchableSelectOption[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Buscar...',
  disabled,
}: SearchableSelectProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const selected = options.find((o) => o.value === value)

  const filtered = query.trim()
    ? options.filter((o) =>
        o.label.toLowerCase().includes(query.toLowerCase()) ||
        (o.sub ?? '').toLowerCase().includes(query.toLowerCase()),
      )
    : options

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function handleSelect(optionValue: string) {
    onChange(optionValue)
    setOpen(false)
    setQuery('')
  }

  function handleClear(e: React.MouseEvent) {
    e.stopPropagation()
    onChange('')
    setQuery('')
    setOpen(false)
  }

  function handleOpen() {
    if (disabled) return
    setOpen(true)
    setQuery('')
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Trigger */}
      {!open ? (
        <button
          type="button"
          onClick={handleOpen}
          disabled={disabled}
          className="w-full flex items-center justify-between gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm text-left transition-colors hover:border-primary-500 focus:border-primary-500 focus:ring-1 focus:ring-primary-100 outline-none disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {selected ? (
            <div className="flex-1 min-w-0">
              <span className="font-medium text-fg truncate block">{selected.label}</span>
              {selected.sub && <span className="text-xs text-fg-muted dark:text-fg-muted">{selected.sub}</span>}
            </div>
          ) : (
            <span className="text-fg-muted dark:text-fg-muted">{placeholder}</span>
          )}
          <div className="flex items-center gap-1 shrink-0">
            {selected && (
              <span
                onClick={handleClear}
                className="p-0.5 text-gray-300 dark:text-fg-muted hover:text-red-400 transition-colors cursor-pointer"
              >
                <X size={13} />
              </span>
            )}
            <ChevronDown size={14} className="text-fg-muted dark:text-fg-muted" />
          </div>
        </button>
      ) : (
        /* Search input */
        <div className="flex items-center gap-2 rounded-lg border border-primary-500 ring-1 ring-primary-100 bg-white px-3 py-2">
          <Search size={14} className="text-fg-muted dark:text-fg-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar produto..."
            className="flex-1 text-sm outline-none bg-transparent text-fg placeholder:text-fg-muted/70 dark:placeholder:text-fg-muted/70"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="text-gray-300 dark:text-fg-muted hover:text-fg-muted dark:hover:text-fg-muted">
              <X size={13} />
            </button>
          )}
        </div>
      )}

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-border rounded-xl shadow-lg max-h-56 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="px-4 py-3 text-sm text-fg-muted dark:text-fg-muted text-center">Nenhum produto encontrado</p>
          ) : (
            filtered.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSelect(opt.value)}
                className={`w-full flex flex-col items-start px-4 py-2.5 text-sm hover:bg-primary-50 dark:hover:bg-primary-900/20 transition-colors text-left ${
                  opt.value === value ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-500' : 'text-fg'
                }`}
              >
                <span className="font-medium">{opt.label}</span>
                {opt.sub && <span className="text-xs text-fg-muted dark:text-fg-muted">{opt.sub}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
