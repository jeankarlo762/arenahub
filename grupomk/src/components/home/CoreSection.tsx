import { Blocks, Workflow, BrainCircuit, Plug, Check } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { BRANDS, accentText } from '../../content';
import { useTheme } from '../../theme';
import { DISPLAY, MONO, OperationCtas, OperationHead, OperationShell, IllustrativeTag } from './shared';

const brand = BRANDS.find((b) => b.slug === 'mk-core')!;

const PILLARS = [
  { icon: Blocks, title: 'Sistemas', text: 'Software desenvolvido para processos específicos.' },
  { icon: Workflow, title: 'Automações', text: 'Processos conectados e executados automaticamente.' },
  { icon: BrainCircuit, title: 'Inteligência artificial', text: 'Agentes capazes de conversar, consultar informações e executar ações.' },
  { icon: Plug, title: 'Integrações', text: 'Conectamos ferramentas, APIs, CRMs e plataformas.' },
];

const CAPABILITIES = [
  'Consultar clientes',
  'Qualificar leads',
  'Registrar informações',
  'Consultar agenda',
  'Executar processos',
  'Integrar sistemas',
  'Transferir atendimento para humanos',
];

interface NodeDef {
  id: string;
  label: string;
  x: number;
  y: number;
  w?: number;
  hub?: boolean;
}

const W = 115;
const H = 44;
const HUB_H = 72;

const NODES: NodeDef[] = [
  { id: 'wa', label: 'WhatsApp', x: 10, y: 60 },
  { id: 'mail', label: 'E-mail', x: 10, y: 150 },
  { id: 'api', label: 'API / Webhook', x: 10, y: 240 },
  { id: 'ia', label: 'Agente IA', x: 205, y: 150 },
  { id: 'core', label: 'MK CORE', x: 385, y: 138, w: 130, hub: true },
  { id: 'db', label: 'Banco de dados', x: 385, y: 20, w: 130 },
  { id: 'human', label: 'Humano', x: 385, y: 262, w: 130 },
  { id: 'crm', label: 'CRM', x: 575, y: 60 },
  { id: 'cal', label: 'Agenda', x: 575, y: 150 },
  { id: 'erp', label: 'ERP', x: 575, y: 240 },
];

// Ligações [origem, destino] com fluxo animado.
const LINKS: [string, string][] = [
  ['wa', 'ia'],
  ['mail', 'ia'],
  ['api', 'ia'],
  ['ia', 'core'],
  ['core', 'crm'],
  ['core', 'cal'],
  ['core', 'erp'],
  ['core', 'db'],
  ['core', 'human'],
];

function nodeById(id: string): NodeDef {
  return NODES.find((n) => n.id === id)!;
}

function linkPath(a: NodeDef, b: NodeDef): string {
  const aw = a.w ?? W;
  const bw = b.w ?? W;
  // Conexões verticais (hub ↔ banco de dados / humano) saem por cima ou por baixo.
  if (a.x === b.x) {
    const down = b.y > a.y;
    const x = a.x + aw / 2;
    const y1 = down ? a.y + (a.hub ? HUB_H : H) : a.y;
    const y2 = down ? b.y : b.y + H;
    return `M ${x} ${y1} L ${x} ${y2}`;
  }
  const right = b.x > a.x;
  const x1 = right ? a.x + aw : a.x;
  const y1 = a.y + (a.hub ? HUB_H / 2 : H / 2);
  const x2 = right ? b.x : b.x + bw;
  const y2 = b.y + H / 2;
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

function AgentDiagram() {
  const { theme } = useTheme();
  const color = accentText(brand, theme);
  return (
    <div
      className="rounded-2xl border gm-border-strong gm-surface p-4 md:p-6"
      style={{ boxShadow: `0 40px 80px -40px ${brand.accent}66` }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
        <span className="gm-text text-sm font-semibold">Agente conectado à operação</span>
        <IllustrativeTag>Representação conceitual</IllustrativeTag>
      </div>
      <div className="overflow-x-auto -mx-2 px-2">
      <svg
        viewBox="0 0 700 320"
        className="w-full h-auto min-w-[560px]"
        role="img"
        aria-label="Diagrama: WhatsApp, e-mail e APIs alimentam um agente de IA, que trabalha com o MK Core conectado a CRM, agenda, ERP, banco de dados e atendimento humano"
      >
        {LINKS.map(([from, to]) => (
          <path
            key={from + to}
            d={linkPath(nodeById(from), nodeById(to))}
            fill="none"
            stroke={color}
            strokeOpacity={0.6}
            strokeWidth={1.5}
            className="gm-flow"
          />
        ))}
        {NODES.map((n) => {
          const w = n.w ?? W;
          const h = n.hub ? HUB_H : H;
          return (
            <g key={n.id}>
              <rect
                x={n.x}
                y={n.y}
                width={w}
                height={h}
                rx={n.hub ? 16 : 10}
                fill={n.hub ? brand.accent : 'var(--gm-bg)'}
                stroke={n.hub ? brand.accent : 'var(--gm-border-strong)'}
                strokeWidth={1}
              />
              <text
                x={n.x + w / 2}
                y={n.y + h / 2 + 4}
                textAnchor="middle"
                fontSize={n.hub ? 16 : 13}
                fontWeight={n.hub ? 800 : 600}
                fontStyle={n.hub ? 'italic' : 'normal'}
                fontFamily='"Inter", sans-serif'
                fill={n.hub ? brand.ctaText : 'var(--gm-text)'}
              >
                {n.label}
              </text>
              {n.id === 'ia' && <circle cx={n.x + w - 10} cy={n.y + 10} r={3.5} fill={brand.accent} className="gm-pulse" />}
            </g>
          );
        })}
      </svg>
      </div>
    </div>
  );
}

export default function CoreSection() {
  const { theme } = useTheme();
  const color = accentText(brand, theme);
  return (
    <OperationShell id="mk-core" brand={brand} alt glow="top-left">
      <OperationHead
        brand={brand}
        index="02"
        align="center"
        headline={
          <>
            O núcleo tecnológico <span style={{ color }}>da sua operação.</span>
          </>
        }
        description="Criamos sistemas, integrações, automações e agentes de inteligência artificial conectados aos processos reais da sua empresa."
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-14">
        {PILLARS.map((p, i) => (
          <AnimatedSection key={p.title} delay={0.06 * i}>
            <div className="h-full rounded-2xl border gm-border gm-surface p-6">
              <span className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: `${brand.accent}22`, color }}>
                <p.icon size={22} />
              </span>
              <h3 className="gm-text font-black italic uppercase text-base mt-4" style={DISPLAY}>
                {p.title}
              </h3>
              <p className="gm-text-70 text-sm mt-2 leading-relaxed">{p.text}</p>
            </div>
          </AnimatedSection>
        ))}
      </div>

      <div className="grid lg:grid-cols-5 gap-10 lg:gap-14 items-center mt-16">
        <div className="lg:col-span-2">
          <AnimatedSection>
            <span className="text-xs uppercase tracking-widest" style={{ ...MONO, color }}>
              // AGENTES DE IA
            </span>
            <h3 className="text-3xl md:text-4xl font-black italic uppercase gm-text mt-4 leading-[1.08]" style={DISPLAY}>
              IA conectada à operação.
              <br />
              <span style={{ color }}>Não apenas um chatbot.</span>
            </h3>
            <p className="gm-text-70 text-sm md:text-base mt-4 leading-relaxed">
              Nossos agentes trabalham dentro dos seus sistemas e podem:
            </p>
          </AnimatedSection>
          <AnimatedSection delay={0.1}>
            <ul className="mt-5 flex flex-col gap-2.5">
              {CAPABILITIES.map((c) => (
                <li key={c} className="flex items-center gap-2.5 gm-text text-sm">
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                    style={{ background: `${brand.accent}33`, color }}
                  >
                    <Check size={12} strokeWidth={3} />
                  </span>
                  {c}
                </li>
              ))}
            </ul>
          </AnimatedSection>
        </div>
        <AnimatedSection delay={0.15} className="lg:col-span-3">
          <AgentDiagram />
        </AnimatedSection>
      </div>

      <div className="flex justify-center">
        <OperationCtas
          brand={brand}
          primaryLabel="Conhecer MK CORE"
          path="/mk-core"
          secondaryLabel="Falar sobre um projeto"
          waText="Olá! Quero falar sobre um projeto com a MK Core."
          center
        />
      </div>
    </OperationShell>
  );
}
