import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, CalendarDays, ClipboardList, UserPlus, CalendarRange } from 'lucide-react'
import { useAuthStore } from '../../store/auth.store'
import { Button } from '../ui/Button'

const items = [
  { to: '/bookings', icon: CalendarDays,  label: 'Reserva',    module: 'bookings' },
  { to: '/comandas', icon: ClipboardList, label: 'Comanda',    module: 'comandas' },
  { to: '/clients',  icon: UserPlus,      label: 'Cliente',    module: 'clients' },
  { to: '/rentals',  icon: CalendarRange, label: 'Mensalista', module: 'rentals' },
]

// Menu "+ Novo" do Header: leva à tela de cada cadastro (que já tem o próprio botão de criar).
export function NewMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { hasModule } = useAuthStore()
  const visible = items.filter((i) => hasModule(i.module))

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  if (visible.length === 0) return null

  return (
    <div ref={ref} className="relative hidden sm:block">
      <Button size="md" onClick={() => setOpen((v) => !v)}>
        <Plus size={16} /> Novo
      </Button>
      {open && (
        <div className="absolute right-0 mt-2 w-44 rounded-xl border border-border bg-surface shadow-card p-1 z-30">
          {visible.map(({ to, icon: Icon, label }) => (
            <button
              key={to}
              onClick={() => { setOpen(false); navigate(to) }}
              className="flex w-full items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold italic text-fg hover:bg-surface-hover transition-colors"
            >
              <Icon size={16} className="text-fg-muted" /> {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
