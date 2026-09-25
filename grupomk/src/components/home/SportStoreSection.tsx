import { CircleDot, Shirt, Backpack, Dumbbell, Package, Store, Trophy, ArrowRight, MessageCircle } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { BRANDS, accentText } from '../../content';
import { useTheme } from '../../theme';
import { DISPLAY, MONO, OperationCtas, OperationHead, OperationShell, waLink } from './shared';

const brand = BRANDS.find((b) => b.slug === 'mk-sport-store')!;

const MODALITIES = [
  { name: 'Beach Tennis', photo: '/sport/beach-tennis.jpg' },
  { name: 'Tênis', photo: null },
  { name: 'Futevôlei', photo: '/sport/futevolei.jpg' },
  { name: 'Vôlei de Areia', photo: '/sport/volei-de-areia.jpg' },
];

const CATEGORIES = [
  { icon: Trophy, label: 'Raquetes' },
  { icon: CircleDot, label: 'Bolas' },
  { icon: Shirt, label: 'Roupas' },
  { icon: Backpack, label: 'Acessórios' },
  { icon: Dumbbell, label: 'Equipamentos' },
  { icon: Package, label: 'Kits' },
];

export default function SportStoreSection() {
  const { theme } = useTheme();
  const color = accentText(brand, theme);
  return (
    <OperationShell id="mk-sport-store" brand={brand} alt glow="top-left">
      <OperationHead
        brand={brand}
        index="04"
        headline={
          <>
            Produtos para quem <span style={{ color }}>vive o esporte.</span>
          </>
        }
        description="Uma operação especializada no ecossistema esportivo, conectando atletas, arenas e produtos."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mt-12">
        {MODALITIES.map((m, i) => (
          <AnimatedSection key={m.name} delay={0.07 * i}>
            <div className="group relative aspect-[3/4] rounded-2xl overflow-hidden border gm-border-strong">
              {m.photo ? (
                <img
                  src={m.photo}
                  alt={m.name}
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              ) : (
                <div
                  className="absolute inset-0 flex items-center justify-center"
                  style={{ background: `radial-gradient(circle at 50% 35%, ${brand.accent}44, #1C1C1E 70%)` }}
                >
                  <CircleDot size={64} strokeWidth={1.2} style={{ color: brand.accent }} />
                </div>
              )}
              <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(10,10,10,0.88) 8%, rgba(10,10,10,0.05) 60%)' }} />
              <div className="absolute left-0 right-0 bottom-0 p-4">
                <span className="text-[10px] uppercase tracking-widest" style={{ ...MONO, color: brand.accent }}>
                  Modalidade
                </span>
                <p className="font-black italic uppercase text-lg md:text-xl leading-tight mt-1" style={{ ...DISPLAY, color: '#F8F8F8' }}>
                  {m.name}
                </p>
              </div>
            </div>
          </AnimatedSection>
        ))}
      </div>

      <div className="grid lg:grid-cols-5 gap-4 md:gap-5 mt-4 md:mt-5">
        <AnimatedSection delay={0.1} className="lg:col-span-3">
          <div className="h-full rounded-2xl border gm-border gm-surface p-6 md:p-7">
            <div className="flex items-center gap-2.5">
              <Store size={18} style={{ color }} />
              <h3 className="gm-text font-black italic uppercase text-base" style={DISPLAY}>Categorias</h3>
            </div>
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-5">
              {CATEGORIES.map((c) => (
                <li
                  key={c.label}
                  className="flex items-center gap-2.5 rounded-xl border gm-border px-3.5 py-3 gm-text text-sm"
                  style={{ background: 'var(--gm-bg)' }}
                >
                  <c.icon size={16} style={{ color }} />
                  {c.label}
                </li>
              ))}
            </ul>
          </div>
        </AnimatedSection>

        <AnimatedSection delay={0.18} className="lg:col-span-2">
          <div
            className="h-full rounded-2xl border p-6 md:p-7 flex flex-col"
            style={{ borderColor: `${brand.accent}66`, background: `linear-gradient(160deg, ${brand.accent}1A, transparent 65%)` }}
          >
            <span className="text-xs uppercase tracking-widest" style={{ ...MONO, color }}>
              // PARA ARENAS
            </span>
            <p className="gm-text text-base md:text-lg mt-3 leading-relaxed">
              Equipamentos, materiais e produtos para a operação de arenas esportivas.
            </p>
            <a
              href={waLink('Olá! Tenho uma arena e quero saber sobre produtos e materiais da MK Sport Store.')}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-auto pt-6 inline-flex items-center gap-2 text-sm font-semibold gm-text"
            >
              <MessageCircle size={16} style={{ color }} />
              Falar sobre produtos para arenas
              <ArrowRight size={15} />
            </a>
          </div>
        </AnimatedSection>
      </div>

      <OperationCtas
        brand={brand}
        primaryLabel="Conhecer MK SPORT STORE"
        path="/mk-sport-store"
        secondaryLabel="Ver produtos"
        waText="Olá! Quero ver os produtos da MK Sport Store."
      />
    </OperationShell>
  );
}
