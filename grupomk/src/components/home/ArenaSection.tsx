import {
  CalendarDays,
  Link2,
  MessageCircle,
  LayoutGrid,
  Users,
  Repeat,
  Receipt,
  Trophy,
  Wallet,
  BarChart3,
  Globe,
  ShieldCheck,
} from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { BRANDS } from '../../content';
import { DISPLAY, MONO, OperationCtas, OperationHead, OperationShell, ProductShot, IllustrativeTag } from './shared';

const brand = BRANDS.find((b) => b.slug === 'arenahub')!;

const FEATURES = [
  { icon: CalendarDays, title: 'Agendamentos', text: 'Calendário por quadra, filtros, histórico com exportação em CSV e status de cada reserva. Sem conflito de horário.' },
  { icon: Link2, title: 'Agendamento online', text: 'Link público em que o cliente reserva sozinho, sem app e sem criar conta, com disponibilidade em tempo real.' },
  { icon: MessageCircle, title: 'WhatsApp automático', text: 'Confirmação enviada ao cliente assim que ele reserva, com mensagem personalizável e conexão por QR Code.' },
  { icon: LayoutGrid, title: 'Quadras', text: 'Modalidade, preço por horário, duração do slot, foto, horários de funcionamento e ativação de cada quadra.' },
  { icon: Users, title: 'Clientes', text: 'Cadastro automático ao agendar, com histórico de reservas, consumo no bar e total gasto.' },
  { icon: Repeat, title: 'Mensalistas', text: 'Horário fixo, planos de mensal a anual, controle de mensalidades e alerta de atraso.' },
  { icon: Receipt, title: 'Comandas e Bar', text: 'Produtos e categorias, comandas por cliente ou mesa e pagamentos parciais, integrados ao caixa.' },
  { icon: Trophy, title: 'Torneios', text: 'Individual, duplas ou times, com chaveamento automático, bracket e Modo TV para o telão.' },
  { icon: Wallet, title: 'Financeiro', text: 'Entradas e saídas por origem (quadras, bar, mensalistas), taxas por forma de pagamento e o que está pago ou pendente.' },
  { icon: BarChart3, title: 'Relatórios', text: 'Receita diária, ocupação, faturamento por origem, ranking de produtos e mensalistas ativos.' },
  { icon: Globe, title: 'Página da arena', text: 'Landing page própria da arena, com editor de conteúdo, e a marca (cor, logo e nome) da sua arena no sistema.' },
  { icon: ShieldCheck, title: 'Acessos e auditoria', text: 'Perfis de administrador e operador, registro de todas as ações e dados isolados por arena, em conformidade com a LGPD.' },
];

const EXTRAS = ['App instalável (PWA)', 'Modo claro e escuro', 'Suporte por tickets dentro da plataforma', 'Recuperação de senha por SMS'];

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

      <AnimatedSection delay={0.05} className="mt-20">
        <h3 className="text-2xl md:text-3xl font-black italic uppercase gm-text text-center" style={DISPLAY}>
          Veja a <span style={{ color: brand.accent }}>demonstração.</span>
        </h3>
        <div className="relative w-full max-w-4xl mx-auto mt-8 aspect-video rounded-2xl overflow-hidden border gm-border gm-surface">
          <iframe
            className="absolute inset-0 w-full h-full"
            src="https://www.youtube-nocookie.com/embed/4n8Fc88jMEQ"
            title="Demonstração do MK Arena"
            loading="lazy"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </AnimatedSection>

      <AnimatedSection delay={0.05} className="mt-20">
        <h3 className="text-2xl md:text-3xl font-black italic uppercase gm-text text-center" style={DISPLAY}>
          Tudo o que a sua arena <span style={{ color: brand.accent }}>precisa em um só lugar.</span>
        </h3>
      </AnimatedSection>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-10">
        {FEATURES.map((f, i) => (
          <AnimatedSection key={f.title} delay={0.04 * (i % 3)}>
            <div className="h-full rounded-2xl border gm-border gm-surface p-6">
              <span className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${brand.accent}22`, color: brand.accent }}>
                <f.icon size={20} />
              </span>
              <h4 className="gm-text font-black italic uppercase text-base mt-4" style={DISPLAY}>{f.title}</h4>
              <p className="gm-text-70 text-sm mt-2 leading-relaxed">{f.text}</p>
            </div>
          </AnimatedSection>
        ))}
      </div>
      <AnimatedSection delay={0.1}>
        <ul className="flex flex-wrap justify-center gap-2.5 mt-8">
          {EXTRAS.map((e) => (
            <li key={e} className="text-xs gm-text px-3.5 py-2 rounded-full border gm-border gm-surface" style={MONO}>{e}</li>
          ))}
        </ul>
      </AnimatedSection>
    </OperationShell>
  );
}
