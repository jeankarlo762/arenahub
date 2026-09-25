import { CalendarDays, Users, LayoutGrid, Repeat, Wallet, Receipt, Trophy, BarChart3 } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { BRANDS } from '../../content';
import { MONO, OperationCtas, OperationHead, OperationShell, ProductShot, IllustrativeTag } from './shared';

const brand = BRANDS.find((b) => b.slug === 'arenahub')!;

const FEATURES = [
  { icon: CalendarDays, label: 'Agendamentos' },
  { icon: Users, label: 'Clientes' },
  { icon: LayoutGrid, label: 'Quadras' },
  { icon: Repeat, label: 'Mensalistas' },
  { icon: Wallet, label: 'Financeiro' },
  { icon: Receipt, label: 'PDV / Comandas' },
  { icon: Trophy, label: 'Torneios' },
  { icon: BarChart3, label: 'Relatórios' },
];

const KPIS = [
  { label: 'Agendamentos hoje', value: '24' },
  { label: 'Receita do mês', value: 'R$ 18.450' },
  { label: 'Quadras ativas', value: '8' },
  { label: 'Torneios ativos', value: '2' },
];

// Grade simples: linhas = quadras, colunas = horários. 1 = reservado, 2 = mensalista.
const GRID: number[][] = [
  [1, 1, 0, 2, 2, 1, 0],
  [0, 2, 2, 1, 0, 1, 1],
  [1, 0, 1, 1, 2, 0, 1],
  [2, 2, 0, 0, 1, 1, 0],
];
const HOURS = ['18h', '19h', '20h', '21h', '22h', '23h', '00h'];

// Interface ilustrativa usada enquanto não há screenshot real em public/screens/mk-arena-dashboard.png.
function DashboardMock() {
  return (
    <div className="p-4 md:p-5">
      <div className="flex items-center justify-between mb-4">
        <span className="gm-text font-semibold text-sm">Dashboard</span>
        <IllustrativeTag />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        {KPIS.map((k) => (
          <div key={k.label} className="rounded-lg border gm-border gm-surface p-3">
            <p className="gm-text-60 text-[10px] leading-tight">{k.label}</p>
            <p className="text-base md:text-lg font-black italic mt-1 whitespace-nowrap" style={{ fontFamily: '"Archivo", sans-serif', color: brand.accent }}>
              {k.value}
            </p>
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-5 gap-2.5 mt-2.5">
        <div className="md:col-span-3 rounded-lg border gm-border gm-surface p-3">
          <p className="gm-text text-xs font-semibold mb-2.5">Calendário · hoje</p>
          <div className="grid gap-1" style={{ gridTemplateColumns: `24px repeat(${HOURS.length}, 1fr)` }}>
            <span />
            {HOURS.map((h) => (
              <span key={h} className="gm-text-60 text-[9px] text-center" style={MONO}>{h}</span>
            ))}
            {GRID.map((row, r) => (
              <div key={r} className="contents">
                <span className="gm-text-60 text-[9px] self-center" style={MONO}>Q{r + 1}</span>
                {row.map((c, i) => (
                  <span
                    key={i}
                    className="h-5 rounded-sm"
                    style={{
                      background: c === 1 ? brand.accent : c === 2 ? `${brand.accent}66` : 'var(--gm-surface-2)',
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="md:col-span-2 rounded-lg border gm-border gm-surface p-3">
          <p className="gm-text text-xs font-semibold mb-2.5">Próximas reservas</p>
          {['Beach tennis · Q1', 'Futevôlei · Q3', 'Vôlei · Q2'].map((r, i) => (
            <div key={r} className={`flex items-center justify-between py-1.5 ${i > 0 ? 'border-t gm-border' : ''}`}>
              <span className="gm-text text-[11px]">{r}</span>
              <span className="gm-text-60 text-[10px]" style={MONO}>{19 + i}:00</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ArenaSection() {
  return (
    <OperationShell id="mk-arena" brand={brand} glow="top-right">
      <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
        <div>
          <OperationHead
            brand={brand}
            index="01"
            headline={<>Gestão completa para <span style={{ color: brand.accent }}>arenas esportivas.</span></>}
            description="Centralize sua operação em uma única plataforma. Agendamentos, clientes, quadras, financeiro, mensalistas, torneios, comandas e gestão trabalhando juntos."
          />
          <AnimatedSection delay={0.2}>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-3 mt-8">
              {FEATURES.map((f) => (
                <li key={f.label} className="flex items-center gap-2.5 gm-text text-sm">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: `${brand.accent}22`, color: brand.accent }}
                  >
                    <f.icon size={16} />
                  </span>
                  {f.label}
                </li>
              ))}
            </ul>
          </AnimatedSection>
          <OperationCtas
            brand={brand}
            primaryLabel="Conhecer MK ARENA"
            path="/mk-arena"
            secondaryLabel="Solicitar demonstração"
            waText="Olá! Quero solicitar uma demonstração do MK Arena."
          />
        </div>

        <AnimatedSection delay={0.2}>
          <ProductShot
            file="mk-arena-dashboard.png"
            alt="Dashboard do MK Arena com agendamentos, receita e quadras"
            title="MK Arena — Dashboard"
            accent={brand.accent}
            fallback={<DashboardMock />}
          />
        </AnimatedSection>
      </div>
    </OperationShell>
  );
}
