import type { CSSProperties } from 'react'
import { CalendarDays, ClipboardList, Beer, Users, Plus } from 'lucide-react'
import { css, resolveTheme, type ArenaBrand, type ThemeMode } from '../../utils/arenaTheme'

// Miniatura do painel com as cores escolhidas — usa a MESMA resolução de cores que o tema aplicado
// (resolveTheme), então o que aparece aqui é o que a equipe vai ver. Só ilustração: nada é clicável.

interface Props {
  brand: ArenaBrand
  mode: ThemeMode
  arenaName: string
  logoUrl: string | null
}

const BARS = [0.55, 0.8, 0.45, 0.95, 0.62, 0.74, 0.38]

export function ThemePreview({ brand, mode, arenaName, logoUrl }: Props) {
  const t = resolveTheme(brand, mode)
  const { base } = t
  const initials = arenaName.split(' ').map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'A'

  const railItem = (active: boolean): CSSProperties => ({
    background: active ? css(t.navActive) : 'transparent',
    color: active ? css(t.navActiveFg) : css(t.railFg),
  })

  return (
    <div
      role="img"
      aria-label={`Prévia do sistema no modo ${mode === 'dark' ? 'escuro' : 'claro'}`}
      className="rounded-xl overflow-hidden border select-none text-left"
      style={{ borderColor: css(base.border), background: css(base.background), fontSize: 11 }}
    >
      <div className="flex h-[250px]">
        {/* Menu lateral */}
        <div className="w-[38%] shrink-0 flex flex-col gap-1.5 p-2" style={{ background: css(t.rail) }}>
          <div className="flex items-center gap-1.5 rounded-md px-1.5 py-1.5 mb-1" style={{ background: css(t.rail2) }}>
            {logoUrl ? (
              <img src={logoUrl} alt="" className="w-5 h-5 rounded object-contain bg-white p-px shrink-0" />
            ) : (
              <span className="w-5 h-5 rounded flex items-center justify-center text-[8px] font-bold shrink-0" style={{ background: css(t.navActive, 0.25), color: css(t.railFg) }}>
                {initials}
              </span>
            )}
            <span className="truncate font-semibold" style={{ color: css(t.railFg) }}>{arenaName}</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-md px-1.5 h-6" style={{ background: css(t.rail2) }}>
            <span className="w-[3px] h-3 rounded-full" style={{ background: css(t.primary) }} />
            <span className="font-bold uppercase tracking-wide text-[8.5px]" style={{ color: css(t.railFg) }}>Operação</span>
          </div>
          {[
            { icon: CalendarDays, label: 'Agendamentos', active: true },
            { icon: ClipboardList, label: 'Comandas', active: false },
            { icon: Beer, label: 'Bar', active: false },
          ].map(({ icon: Icon, label, active }) => (
            <div key={label} className="flex items-center gap-1.5 rounded-md ml-1.5 px-1.5 h-6 font-semibold italic" style={railItem(active)}>
              <Icon size={11} className="shrink-0" />
              <span className="truncate">{label}</span>
            </div>
          ))}
          <div className="flex items-center gap-1.5 rounded-md px-1.5 h-6 mt-1" style={{ background: css(t.rail2, 0.5) }}>
            <span className="w-[3px] h-3 rounded-full" style={{ background: 'rgb(3,105,161)' }} />
            <span className="font-bold uppercase tracking-wide text-[8.5px]" style={{ color: css(t.railMuted) }}>Pessoas</span>
          </div>
          <div className="mt-auto flex items-center gap-1.5 px-1.5" style={{ color: css(t.railMuted) }}>
            <Users size={11} /> <span className="truncate">Administrador</span>
          </div>
        </div>

        {/* Conteúdo */}
        <div className="flex-1 min-w-0 flex flex-col gap-2 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold italic text-[12px] truncate" style={{ color: css(base.fg) }}>Agendamentos</span>
            <span className="inline-flex items-center gap-1 rounded-md px-2 h-6 font-semibold italic shrink-0" style={{ background: css(t.primary), color: css(t.onPrimary) }}>
              <Plus size={10} /> Novo
            </span>
          </div>

          <div className="rounded-lg border p-2 flex flex-col gap-1.5" style={{ background: css(base.surface), borderColor: css(base.border) }}>
            <div className="flex items-center justify-between">
              <span className="font-semibold" style={{ color: css(base.fg) }}>Quadra 1, 18:00</span>
              <span className="rounded-full px-1.5 py-px text-[9px] font-semibold" style={{ background: css(t.primarySoft), color: css(t.primarySoftFg) }}>
                Confirmado
              </span>
            </div>
            <span style={{ color: css(base.fgMuted) }}>Rafael Oliveira</span>
          </div>

          <div className="rounded-lg border p-2 flex-1 flex flex-col" style={{ background: css(base.surface), borderColor: css(base.border) }}>
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-semibold" style={{ color: css(base.fg) }}>Faturamento</span>
              <span className="font-semibold underline underline-offset-2" style={{ color: css(t.link) }}>Ver relatório</span>
            </div>
            <div className="flex-1 flex items-end gap-1">
              {BARS.map((h, i) => (
                <span
                  key={i}
                  className="flex-1 rounded-t-sm"
                  style={{ height: `${h * 100}%`, background: css(i % 2 === 0 ? t.primary : t.chart2) }}
                />
              ))}
            </div>
            <div className="flex items-center gap-3 mt-1.5 text-[9px]" style={{ color: css(base.fgMuted) }}>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{ background: css(t.primary) }} />Quadras</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{ background: css(t.chart2) }} />Bar</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
