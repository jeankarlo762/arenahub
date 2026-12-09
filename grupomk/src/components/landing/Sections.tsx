import {
  ArrowRight, Check, X, Plus, Quote, CalendarDays, Link2, MessageCircle, LayoutGrid, Users, Repeat,
  Receipt, Trophy, Wallet, BarChart3, Palette, ShieldCheck, PlayCircle, Play,
} from 'lucide-react';
import { useRef, useState } from 'react';
import AnimatedSection from '../AnimatedSection';
import { AgendaMock, PhoneBookingMock } from './Mocks';
import { ArenaHubLogo, ArenaHubMark, ButtonLink, Container, Eyebrow, GrupoMkLogo, SectionHeading } from '../ui';
import {
  ABOUT, BENEFITS, FAQ_ITEMS, FEATURES, HERO_POINTS, LINKS, PROBLEMS, PUBLIC_LINK_POINTS, SOLUTIONS,
  SPORTS, STEPS, TESTIMONIALS, type FeatureIcon,
} from '../../content';

const ICONS: Record<FeatureIcon, React.ElementType> = {
  CalendarDays, Link2, MessageCircle, LayoutGrid, Users, Repeat, Receipt, Trophy, Wallet, BarChart3, Palette, ShieldCheck,
};

export function Hero() {
  return (
    <section id="inicio" className="relative pt-28 pb-20 md:pt-36 md:pb-28 overflow-hidden">
      <div className="absolute inset-0 mk-grid-bg pointer-events-none" aria-hidden />
      <div className="absolute -top-48 right-[-10%] w-[640px] h-[640px] rounded-full bg-mk-500/20 blur-[120px] pointer-events-none" aria-hidden />

      <Container className="relative grid lg:grid-cols-[1.05fr_1fr] gap-14 lg:gap-12 items-center">
        <div>
          <AnimatedSection>
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 pl-1.5 pr-3.5 py-1.5 text-xs text-fg">
              <ArenaHubMark size={20} />
              <span className="italic font-semibold">Arena Hub</span>
              <span className="text-fg-2">· o sistema do Grupo MK para arenas</span>
            </span>
          </AnimatedSection>
          <AnimatedSection delay={0.08}>
            <h1 className="mk-display text-[2.6rem] leading-[1.04] sm:text-6xl lg:text-[4.1rem] mt-6 text-fg">
              Sua arena organizada, <span className="text-mk-500">do agendamento ao caixa.</span>
            </h1>
          </AnimatedSection>
          <AnimatedSection delay={0.16}>
            <p className="text-fg-2 text-base md:text-lg leading-relaxed mt-6 max-w-xl">
              O Arena Hub é o braço direito do dono da arena: agenda sem conflito, reserva online com sinal no Pix,
              comandas, mensalistas, torneios e financeiro — tudo num painel só.
            </p>
          </AnimatedSection>
          <AnimatedSection delay={0.24} className="flex flex-col sm:flex-row gap-3 mt-9">
            <ButtonLink href={LINKS.demo} size="lg">
              Agendar demonstração <ArrowRight size={16} />
            </ButtonLink>
            <ButtonLink href="#apresentacao" variant="secondary" size="lg" external={false}>
              <PlayCircle size={17} className="text-mk-500" /> Assistir apresentação
            </ButtonLink>
          </AnimatedSection>
          <AnimatedSection delay={0.32} className="flex flex-wrap gap-x-5 gap-y-2 mt-8">
            {HERO_POINTS.map((p) => (
              <span key={p} className="inline-flex items-center gap-1.5 text-sm text-fg">
                <Check size={15} className="text-mk-500" /> {p}
              </span>
            ))}
          </AnimatedSection>
        </div>

        <AnimatedSection delay={0.2} className="lg:pl-6">
          <AgendaMock />
        </AnimatedSection>
      </Container>
    </section>
  );
}

export function Sports() {
  return (
    <section className="py-14 border-y border-line bg-bg-alt">
      <Container className="grid md:grid-cols-[1fr_2fr] gap-8 items-center">
        <AnimatedSection>
          <p className="mk-display text-2xl md:text-3xl text-fg leading-tight">
            Feito pra quem vive <span className="text-mk-500">dentro da quadra.</span>
          </p>
          <p className="text-fg-2 text-sm md:text-base mt-3 leading-relaxed">
            Beach tennis, futevôlei, vôlei, society, padel: você cadastra as quadras e modalidades da sua arena.
          </p>
        </AnimatedSection>
        <div className="grid grid-cols-3 gap-3">
          {SPORTS.map((s, i) => (
            <AnimatedSection key={s.name} delay={i * 0.08}>
              <figure className="relative aspect-[4/5] rounded-xl overflow-hidden border border-line">
                <img src={s.image} alt={s.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                <figcaption className="absolute bottom-3 left-3 right-3 italic font-bold text-white text-sm md:text-base">{s.name}</figcaption>
              </figure>
            </AnimatedSection>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function Presentation() {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  function play() {
    setStarted(true);
    void ref.current?.play();
  }

  return (
    <section id="apresentacao" className="pt-20 md:pt-28">
      <Container>
        <SectionHeading
          center
          eyebrow="Apresentação"
          title={<>Conheça o Arena Hub <span className="text-mk-500 whitespace-nowrap">em 1 minuto.</span></>}
          text="Da reserva no link ao relatório no fim do mês: veja como o sistema do Grupo MK organiza a rotina da sua arena."
        />
        <AnimatedSection delay={0.1}>
          <div className="relative w-full max-w-5xl mx-auto mt-10 aspect-video rounded-2xl overflow-hidden border border-line bg-black shadow-[0_40px_80px_-30px_rgba(0,0,0,0.6)]">
            <video
              ref={ref}
              className="absolute inset-0 w-full h-full"
              src={LINKS.presentation}
              poster={LINKS.presentationPoster}
              preload="metadata"
              playsInline
              controls={started}
              onEnded={() => setStarted(false)}
              aria-label="Vídeo de apresentação do Arena Hub com narração"
            />
            {!started && (
              <button
                type="button"
                onClick={play}
                className="group absolute inset-0 grid place-items-center bg-black/35 hover:bg-black/25 transition-colors"
                aria-label="Assistir à apresentação do Arena Hub"
              >
                <span className="flex items-center gap-3 rounded-full bg-mk-500 p-2.5 sm:pl-5 sm:pr-7 sm:py-4 text-white shadow-[0_12px_32px_-8px_rgba(184,0,0,0.8)] transition-transform group-hover:scale-105">
                  <span className="w-11 h-11 rounded-full bg-white text-mk-500 grid place-items-center">
                    <Play size={20} fill="currentColor" className="ml-0.5" />
                  </span>
                  <span className="hidden sm:block text-left">
                    <span className="block italic font-bold text-lg leading-tight">Assistir apresentação</span>
                    <span className="block text-xs text-white/85">1 minuto · com narração</span>
                  </span>
                </span>
              </button>
            )}
          </div>
        </AnimatedSection>
      </Container>
    </section>
  );
}

export function Problem() {
  return (
    <section id="arena-hub" className="py-20 md:py-28">
      <Container>
        <SectionHeading
          eyebrow="O problema"
          title={<>Caderno + grupo de WhatsApp <span className="text-mk-500">não organizam uma arena.</span></>}
          text="O Arena Hub nasceu pra resolver a falta de organização que custa horário, dinheiro e paciência do dono."
        />
        <div className="grid md:grid-cols-2 gap-5 mt-12">
          <AnimatedSection className="rounded-2xl border border-line bg-surface p-6 md:p-8">
            <p className="mk-eyebrow text-xs text-fg">Hoje</p>
            <ul className="mt-5 space-y-3">
              {PROBLEMS.map((p) => (
                <li key={p} className="flex items-start gap-3">
                  <span className="mt-0.5 w-6 h-6 shrink-0 rounded-full bg-red-500/15 text-red-500 grid place-items-center"><X size={13} /></span>
                  <span className="text-fg">{p}</span>
                </li>
              ))}
            </ul>
          </AnimatedSection>
          <AnimatedSection delay={0.1} className="relative rounded-2xl border border-mk-500/50 bg-surface p-6 md:p-8 overflow-hidden">
            <div className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-mk-500/15 blur-3xl" aria-hidden />
            <div className="relative flex items-center gap-2"><ArenaHubLogo size={24} /></div>
            <ul className="relative mt-5 space-y-3">
              {SOLUTIONS.map((s) => (
                <li key={s} className="flex items-start gap-3">
                  <span className="mt-0.5 w-6 h-6 shrink-0 rounded-full bg-emerald-500/15 text-emerald-500 grid place-items-center"><Check size={13} /></span>
                  <span className="text-fg">{s}</span>
                </li>
              ))}
            </ul>
          </AnimatedSection>
        </div>
      </Container>
    </section>
  );
}

export function Features() {
  return (
    <section id="funcionalidades" className="py-20 md:py-28 bg-bg-alt border-y border-line">
      <Container>
        <SectionHeading
          eyebrow="Funcionalidades"
          title={<>Tudo que a sua arena precisa. <span className="text-mk-500">Num lugar só.</span></>}
          text="Módulos que conversam entre si: a reserva vira cliente, a comanda vira caixa e o caixa vira relatório."
        />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-12">
          {FEATURES.map((f, i) => {
            const Icon = ICONS[f.icon];
            return (
              <AnimatedSection key={f.title} delay={(i % 3) * 0.06}>
                <article className="group h-full rounded-xl border border-line bg-surface p-5 transition-colors hover:border-mk-300/60">
                  <span className="w-10 h-10 rounded-lg bg-mk-500 text-white grid place-items-center shadow-[0_6px_16px_-6px_rgba(184,0,0,0.7)] transition-transform group-hover:-translate-y-0.5">
                    <Icon size={18} />
                  </span>
                  <h3 className="italic font-bold text-lg text-fg mt-4">{f.title}</h3>
                  <p className="text-fg-2 text-sm leading-relaxed mt-1.5">{f.text}</p>
                </article>
              </AnimatedSection>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

export function PublicLink() {
  return (
    <section id="reserva-online" className="relative py-20 md:py-28 overflow-hidden">
      <div className="absolute left-[-10%] top-1/3 w-[520px] h-[520px] rounded-full bg-mk-500/15 blur-[120px] pointer-events-none" aria-hidden />
      <Container className="relative grid lg:grid-cols-2 gap-14 items-center">
        <AnimatedSection className="order-2 lg:order-1">
          <PhoneBookingMock />
        </AnimatedSection>
        <div className="order-1 lg:order-2">
          <SectionHeading
            eyebrow="Reserva online"
            title={<>O cliente reserva e paga o sinal <span className="text-mk-500">sem te chamar.</span></>}
            text="Cada arena ganha um link de reserva com a sua marca. Coloque na bio do Instagram e no status do WhatsApp."
          />
          <div className="grid sm:grid-cols-2 gap-4 mt-9">
            {PUBLIC_LINK_POINTS.map((p, i) => (
              <AnimatedSection key={p.title} delay={i * 0.06} className="rounded-xl border border-line bg-surface p-4">
                <p className="italic font-bold text-fg">{p.title}</p>
                <p className="text-fg-2 text-sm leading-relaxed mt-1.5">{p.text}</p>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}

export function Video() {
  return (
    <section className="pb-20 md:pb-28">
      <Container>
        <AnimatedSection className="text-center">
          <Eyebrow>Demonstração</Eyebrow>
          <h2 className="mk-display text-3xl md:text-4xl text-fg mt-4 flex items-center justify-center gap-3">
            <PlayCircle className="text-mk-500 hidden sm:block" size={34} /> Veja o sistema por dentro
          </h2>
        </AnimatedSection>
        <AnimatedSection delay={0.1}>
          <div className="relative w-full max-w-4xl mx-auto mt-10 aspect-video rounded-2xl overflow-hidden border border-line bg-surface shadow-2xl">
            <iframe
              className="absolute inset-0 w-full h-full"
              src={LINKS.video}
              title="Demonstração do Arena Hub"
              loading="lazy"
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </AnimatedSection>
      </Container>
    </section>
  );
}

export function HowItWorks() {
  return (
    <section id="como-funciona" className="py-20 md:py-28 bg-bg-alt border-y border-line">
      <Container>
        <SectionHeading
          center
          eyebrow="Como funciona"
          title={<>Da primeira conversa à <span className="text-mk-500">arena no automático.</span></>}
          text="Você não recebe só um login. O time do Grupo MK coloca o Arena Hub pra rodar junto com você."
        />
        <ol className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 mt-14">
          {STEPS.map((s, i) => (
            <AnimatedSection key={s.title} delay={i * 0.08}>
              <li className="relative h-full rounded-xl border border-line bg-surface p-6">
                <span className="mk-display text-5xl text-mk-500/90 leading-none">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="italic font-bold text-lg text-fg mt-4">{s.title}</h3>
                <p className="text-fg-2 text-sm leading-relaxed mt-2">{s.text}</p>
                {i < STEPS.length - 1 && (
                  <ArrowRight size={18} className="hidden lg:block absolute top-8 -right-3.5 z-10 text-mk-500 bg-bg-alt rounded-full" aria-hidden />
                )}
              </li>
            </AnimatedSection>
          ))}
        </ol>
      </Container>
    </section>
  );
}

export function Benefits() {
  return (
    <section className="py-20 md:py-28">
      <Container>
        <SectionHeading
          eyebrow="O que muda"
          title={<>Menos correria. <span className="text-mk-500">Mais quadra ocupada.</span></>}
        />
        <div className="grid md:grid-cols-3 gap-4 mt-12">
          {BENEFITS.map((b, i) => (
            <AnimatedSection key={b.title} delay={i * 0.08} className="rounded-xl border border-line bg-surface p-6">
              <span className="block h-1 w-10 rounded-full bg-mk-500" />
              <h3 className="italic font-extrabold text-xl text-fg mt-5">{b.title}</h3>
              <p className="text-fg-2 text-sm leading-relaxed mt-2">{b.text}</p>
            </AnimatedSection>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-4 mt-6">
          {TESTIMONIALS.map((t, i) => (
            <AnimatedSection key={t.name} delay={i * 0.08}>
              <figure className="h-full rounded-xl border border-line bg-surface p-6 flex flex-col">
                <Quote size={22} className="text-mk-500" />
                <blockquote className="text-fg text-base leading-relaxed mt-4 flex-1">“{t.quote}”</blockquote>
                <figcaption className="mt-5 pt-4 border-t border-line">
                  <span className="block italic font-bold text-sm text-fg">{t.name}</span>
                  <span className="block text-xs text-fg-2">{t.role}</span>
                </figcaption>
              </figure>
            </AnimatedSection>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function AboutGroup() {
  return (
    <section id="grupo-mk" className="py-20 md:py-28 bg-bg-alt border-y border-line">
      <Container className="grid lg:grid-cols-[1fr_1.2fr] gap-12 items-start">
        <AnimatedSection>
          <GrupoMkLogo size={52} />
          <h2 className="mk-display text-3xl md:text-5xl leading-[1.08] text-fg mt-7">
            Quem está por trás do <span className="text-mk-500">Arena Hub.</span>
          </h2>
          <p className="text-fg-2 text-base md:text-lg leading-relaxed mt-5">{ABOUT.text}</p>
          <div className="flex flex-wrap gap-3 mt-8">
            <ButtonLink href={LINKS.whatsapp} variant="secondary">
              <MessageCircle size={16} /> Falar com o Grupo MK
            </ButtonLink>
            <ButtonLink href={LINKS.instagramUrl} variant="ghost">
              {LINKS.instagramHandle}
            </ButtonLink>
          </div>
        </AnimatedSection>
        <div className="grid gap-4">
          {ABOUT.pillars.map((p, i) => (
            <AnimatedSection key={p.title} delay={i * 0.08} className="flex gap-4 rounded-xl border border-line bg-surface p-5">
              <span className="mk-display text-2xl text-mk-500 leading-none w-9 shrink-0">{String(i + 1).padStart(2, '0')}</span>
              <span>
                <span className="block italic font-bold text-lg text-fg">{p.title}</span>
                <span className="block text-fg-2 text-sm leading-relaxed mt-1">{p.text}</span>
              </span>
            </AnimatedSection>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function Faq() {
  return (
    <section id="duvidas" className="py-20 md:py-28">
      <Container className="max-w-3xl">
        <SectionHeading center eyebrow="Dúvidas" title="Perguntas frequentes" />
        <div className="mt-12 flex flex-col gap-3">
          {FAQ_ITEMS.map((f, i) => (
            <AnimatedSection key={f.question} delay={i * 0.04}>
              <details className="group rounded-xl border border-line bg-surface open:border-mk-500/50">
                <summary className="flex items-center justify-between gap-4 cursor-pointer p-5">
                  <span className="italic font-semibold text-fg">{f.question}</span>
                  <Plus size={18} className="mk-faq-icon shrink-0 text-mk-500 transition-transform" />
                </summary>
                <p className="px-5 pb-5 -mt-1 text-fg-2 text-sm leading-relaxed">{f.answer}</p>
              </details>
            </AnimatedSection>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function FinalCta() {
  return (
    <section id="contato" className="pb-24">
      <Container>
        <AnimatedSection className="relative overflow-hidden rounded-3xl bg-mk-500 px-6 py-14 md:px-14 md:py-16 text-white">
          <div className="absolute inset-0 opacity-[0.12] [background-image:repeating-linear-gradient(-55deg,#fff_0_2px,transparent_2px_22px)]" aria-hidden />
          <div className="relative grid md:grid-cols-[1.4fr_1fr] gap-8 items-center">
            <div>
              <h2 className="mk-display text-3xl md:text-5xl leading-[1.06]">Quer ver o Arena Hub rodando na sua arena?</h2>
              <p className="text-white/90 text-base md:text-lg mt-4 max-w-xl">
                Agende uma demonstração com o time do Grupo MK pelo WhatsApp e tire suas dúvidas.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row md:flex-col gap-3 md:items-end [&>a]:md:w-72">
              <a
                href={LINKS.demo}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-white text-mk-700 italic font-semibold px-7 py-3.5 hover:bg-mk-50 transition-colors"
              >
                Agendar demonstração <ArrowRight size={16} />
              </a>
              <a
                href={LINKS.app}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/50 italic font-semibold px-7 py-3.5 hover:bg-white/10 transition-colors"
              >
                Já sou cliente · Entrar
              </a>
            </div>
          </div>
        </AnimatedSection>
      </Container>
    </section>
  );
}
