import { useEffect, useRef, useState } from 'react'
import { ChevronsUpDown, Check } from 'lucide-react'
import { cn } from '../../utils/cn'
import { useAuthStore } from '../../store/auth.store'
import { useUnitStore } from '../../store/unit.store'
import * as arenaApi from '../../api/arena.api'

// Seletor de arena da barra lateral (Redesign A): logo, nome e cidade da arena do
// usuário. Se a arena tem mais de uma unidade ativa, abre uma lista para escolher
// a unidade (ou "Todas") — a escolha vai no header x-unit-id de toda requisição.
// Cada página monta a própria Sidebar, então este cartão remonta a cada clique no menu. Sem cache ele
// sumia até o servidor responder e o menu inteiro "pulava" para cima e para baixo.
// Guardado por usuário: outro login no mesmo navegador não vê a arena anterior.
const cache: { userId: string | null; arena: arenaApi.ArenaInfo | null; units: arenaApi.ArenaUnit[] } = {
  userId: null, arena: null, units: [],
}
function cacheFor(userId: string | null) {
  if (cache.userId !== userId) Object.assign(cache, { userId, arena: null, units: [] })
  return cache
}

export function ArenaSwitcher({ collapsed }: { collapsed: boolean }) {
  const role = useAuthStore((s) => s.user?.role)
  const userId = useAuthStore((s) => s.user?.id ?? null)
  const { unitId, setUnitId } = useUnitStore()
  const [arena, setArena] = useState<arenaApi.ArenaInfo | null>(() => (cache.userId === userId ? cache.arena : null))
  const [units, setUnits] = useState<arenaApi.ArenaUnit[]>(() => (cache.userId === userId ? cache.units : []))
  const [open, setOpen] = useState(false)
  const [logoFailed, setLogoFailed] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!role) return
    const loadArena = () => arenaApi.getArena().then((a) => { cacheFor(userId).arena = a; setArena(a); setLogoFailed(false) }).catch(() => {})
    loadArena()
    // Trocar/remover a logo em Configurações > Geral atualiza o cartão sem recarregar a página.
    window.addEventListener(arenaApi.ARENA_UPDATED_EVENT, loadArena)
    arenaApi.listUnits()
      .then((list) => {
        const active = list.filter((u) => u.active)
        cacheFor(userId).units = active
        setUnits(active)
        // Unidade salva que não existe mais (apagada/desativada): volta para "Todas".
        if (unitId && !active.some((u) => u.id === unitId)) setUnitId(null)
      })
      .catch(() => {})
    return () => window.removeEventListener(arenaApi.ARENA_UPDATED_EVENT, loadArena)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  // Primeira carga (ainda sem cache): reserva o espaço do cartão para o menu não descer quando ele chegar.
  if (!arena?.name) {
    if (!role) return null
    return (
      <div className="px-4 pt-3 shrink-0" aria-hidden>
        <div className={cn('flex items-center gap-3 w-full rounded-xl border border-rail-2 bg-rail-2/40 px-3 py-2.5', collapsed && 'justify-center px-2')}>
          <div className="w-8 h-8 rounded-lg bg-rail-2 shrink-0" />
          {!collapsed && (
            <div className="min-w-0 flex-1 flex flex-col gap-1.5">
              <div className="h-3.5 w-28 rounded bg-rail-2" />
              <div className="h-3 w-20 rounded bg-rail-2" />
            </div>
          )}
        </div>
      </div>
    )
  }

  const multi = units.length > 1
  const current = units.find((u) => u.id === unitId) ?? null
  const subtitle = multi ? (current?.name ?? 'Todas as unidades') : arena.city
  const initials = arena.name.split(' ').map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()

  function choose(id: string | null) {
    setOpen(false)
    if (id === unitId) return
    setUnitId(id)
    // As telas carregam os dados ao montar; recarregar aplica o novo filtro de unidade em todas.
    window.location.reload()
  }

  const photo = arena.logoId && !logoFailed ? (
    <img
      src={arenaApi.arenaLogoUrl(arena.logoId)}
      alt=""
      onError={() => setLogoFailed(true)}
      className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shrink-0"
    />
  ) : (
    <div className="w-8 h-8 rounded-lg bg-primary-500/20 flex items-center justify-center shrink-0 text-xs font-bold text-rail-fg">
      {initials}
    </div>
  )

  const body = (
    <>
      {photo}
      {!collapsed && (
        <>
          <div className="min-w-0 flex-1 text-left">
            <p className="text-sm font-semibold text-rail-fg truncate">{arena.name}</p>
            {subtitle && <p className="text-xs text-rail-muted truncate">{subtitle}</p>}
          </div>
          {multi && <ChevronsUpDown size={16} className="text-rail-muted shrink-0" />}
        </>
      )}
    </>
  )

  const cls = 'flex items-center gap-3 w-full rounded-xl border border-rail-2 bg-rail-2/40 px-3 py-2.5'

  return (
    <div ref={ref} className="relative px-4 pt-3 shrink-0" title={collapsed ? arena.name : undefined}>
      {multi ? (
        <button onClick={() => setOpen((v) => !v)} className={cn(cls, 'hover:bg-rail-2 transition-colors', collapsed && 'justify-center px-2')}>
          {body}
        </button>
      ) : (
        <div className={cn(cls, collapsed && 'justify-center px-2')}>{body}</div>
      )}
      {open && multi && !collapsed && (
        <div className="absolute left-4 right-4 top-full mt-1 z-40 rounded-xl border border-rail-2 bg-rail p-1 shadow-card">
          {[{ id: null as string | null, name: 'Todas as unidades' }, ...units].map((u) => (
            <button
              key={u.id ?? 'all'}
              onClick={() => choose(u.id)}
              className="flex w-full items-center gap-2 px-3 py-2 rounded-lg text-sm text-left text-rail-fg hover:bg-rail-2 transition-colors"
            >
              <span className="flex-1 truncate">{u.name}</span>
              {u.id === unitId && <Check size={14} className="shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
