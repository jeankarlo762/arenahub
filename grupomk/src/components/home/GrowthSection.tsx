import { motion } from 'framer-motion';
import { Megaphone, Compass, Target, LayoutTemplate, Filter, LineChart, Gauge, SlidersHorizontal } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { BRANDS, accentText } from '../../content';
import { useTheme } from '../../theme';
import { MONO, OperationCtas, OperationHead, OperationShell, IllustrativeTag } from './shared';

const brand = BRANDS.find((b) => b.slug === 'mk-scale')!;

const FEATURES = [
  { icon: Megaphone, label: 'Tráfego pago' },
  { icon: Compass, label: 'Estratégia' },
  { icon: Target, label: 'Aquisição' },
  { icon: LayoutTemplate, label: 'Landing Pages' },
  { icon: Filter, label: 'Funis' },
  { icon: LineChart, label: 'Analytics' },
  { icon: Gauge, label: 'Performance' },
  { icon: SlidersHorizontal, label: 'Otimização' },
];

// Valores propositalmente genéricos: é um mockup de interface, não resultado real.
const KPIS = [
  { label: 'Investimento', value: 'R$ XX.XXX' },
  { label: 'Leads', value: 'XXX' },
  { label: 'Conversões', value: 'XX%' },
  { label: 'ROAS', value: 'X.X' },
  { label: 'CAC', value: 'R$ XX' },
  { label: 'CPL', value: 'R$ XX' },
];

const BARS = [38, 52, 44, 63, 58, 74, 69, 88];
const LINE = 'M 0 92 C 40 88, 60 70, 100 74 S 160 48, 200 52 S 260 30, 300 34 S 340 14, 380 10';

function PerformanceMock() {
  const { theme } = useTheme();
  const color = accentText(brand, theme);
  return (
    <div
      className="rounded-2xl border gm-border-strong overflow-hidden"
      style={{ background: 'var(--gm-bg)', boxShadow: `0 40px 80px -30px ${brand.accent}55, 0 0 0 1px ${brand.accent}22` }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap px-4 py-3 border-b gm-border gm-surface">
        <span className="gm-text text-sm font-semibold">Painel de performance</span>
        <IllustrativeTag>Mockup de interface · valores ilustrativos</IllustrativeTag>
      </div>
      <div className="p-4 md:p-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {KPIS.map((k) => (
            <div key={k.label} className="rounded-lg border gm-border gm-surface p-3">
              <p className="gm-text-60 text-[10px] uppercase tracking-wider" style={MONO}>{k.label}</p>
              <p className="text-lg md:text-xl font-black italic mt-1" style={{ fontFamily: '"Archivo", sans-serif', color }}>
                {k.value}
              </p>
            </div>
          ))}
        </div>

        <div className="rounded-lg border gm-border gm-surface p-3 mt-2.5">
          <p className="gm-text text-xs font-semibold mb-2">Leads e conversões por semana</p>
          <svg viewBox="0 0 400 110" className="w-full h-auto" role="img" aria-label="Gráfico ilustrativo de crescimento de leads">
            {BARS.map((h, i) => (
              <motion.rect
                key={i}
                x={12 + i * 48}
                width={30}
                rx={4}
                fill={brand.accent}
                fillOpacity={0.28}
                initial={{ height: 0, y: 100 }}
                whileInView={{ height: h, y: 100 - h }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, delay: 0.1 + i * 0.05, ease: 'easeOut' }}
              />
            ))}
            <motion.path
              d={LINE}
              transform="translate(6 4)"
              fill="none"
              stroke={color}
              strokeWidth={2.5}
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 1.2, delay: 0.4, ease: 'easeOut' }}
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

export default function GrowthSection() {
  const { theme } = useTheme();
  const color = accentText(brand, theme);
  return (
    <OperationShell id="mk-growth" brand={brand} glow="top-right">
      <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
        <AnimatedSection delay={0.2} className="order-2 lg:order-1">
          <PerformanceMock />
        </AnimatedSection>

        <div className="order-1 lg:order-2">
          <OperationHead
            brand={brand}
            index="03"
            headline={
              <>
                Crescimento <span style={{ color }}>orientado por dados.</span>
              </>
            }
            description="Estratégia, aquisição e performance trabalhando juntas para transformar atenção em oportunidades comerciais."
          />
          <AnimatedSection delay={0.2}>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-3 mt-8">
              {FEATURES.map((f) => (
                <li key={f.label} className="flex items-center gap-2.5 gm-text text-sm">
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${brand.accent}22`, color }}>
                    <f.icon size={16} />
                  </span>
                  {f.label}
                </li>
              ))}
            </ul>
          </AnimatedSection>
          <OperationCtas
            brand={brand}
            primaryLabel="Conhecer MK GROWTH"
            path="/mk-growth"
            secondaryLabel="Quero crescer"
            waText="Olá! Quero crescer com a MK Growth."
          />
        </div>
      </div>
    </OperationShell>
  );
}
