import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, User } from 'lucide-react'
import type { Client } from '../../types/client'
import * as clientsApi from '../../api/clients.api'
import { formatPhone } from '../../utils/format'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform)

// Busca global do Header ("Buscar cliente, reserva…"). Atalho ⌘K / Ctrl+K.
// Mostra clientes que batem com o texto; Enter ou "Ver todos" abre a tela de Clientes já filtrada.
export function HeaderSearch() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Client[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrapRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) { setResults([]); return }
    let cancelled = false
    const t = setTimeout(async () => {
      try {
        const list = await clientsApi.listClients(q)
        if (!cancelled) { setResults(list.slice(0, 6)); setActive(0) }
      } catch {
        if (!cancelled) setResults([])
      }
    }, 250)
    return () => { cancelled = true; clearTimeout(t) }
  }, [query])

  function goToClients(q: string) {
    setOpen(false)
    setQuery('')
    inputRef.current?.blur()
    navigate(`/clients?q=${encodeURIComponent(q)}`)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur(); return }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    if (e.key === 'Enter' && query.trim()) {
      const c = results[active]
      goToClients(c ? `${c.firstName} ${c.lastName}`.trim() : query.trim())
    }
  }

  const showPanel = open && query.trim().length >= 2

  return (
    <div ref={wrapRef} className="relative w-[300px] xl:w-[360px]">
      <div className="flex items-center gap-2 h-10 px-4 rounded-full border border-border bg-surface text-fg-muted text-[13px] focus-within:border-primary-500">
        <Search size={15} className="shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Buscar cliente, reserva…"
          aria-label="Buscar cliente ou reserva"
          className="flex-1 min-w-0 bg-transparent outline-none not-italic text-fg placeholder:text-fg-muted"
        />
        <kbd className="text-[11px] px-1.5 py-0.5 rounded-[5px] bg-surface-hover font-semibold font-sans">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </div>
      {showPanel && (
        <div className="absolute left-0 right-0 top-12 rounded-xl border border-border bg-surface shadow-card p-1 z-30">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-sm text-fg-muted">Nenhum cliente encontrado</p>
          ) : results.map((c, i) => (
            <button
              key={c.id}
              onMouseEnter={() => setActive(i)}
              onClick={() => goToClients(`${c.firstName} ${c.lastName}`.trim())}
              className={`flex w-full items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${i === active ? 'bg-surface-hover' : ''}`}
            >
              <User size={15} className="text-fg-muted shrink-0" />
              <span className="flex-1 truncate font-semibold text-fg">{c.firstName} {c.lastName}</span>
              {c.phone && <span className="text-xs text-fg-muted">{formatPhone(c.phone)}</span>}
            </button>
          ))}
          <button
            onClick={() => goToClients(query.trim())}
            className="w-full px-3 py-2 mt-1 border-t border-border text-left text-xs font-semibold text-fg-muted hover:text-fg"
          >
            Ver todos os resultados em Clientes
          </button>
        </div>
      )}
    </div>
  )
}
