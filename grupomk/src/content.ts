// ============================================================
// Grupo MK — Conteúdo centralizado
// Edite aqui para atualizar textos e dados.
//
// IMPORTANTE: os itens marcados com `placeholder: true` (depoimentos e
// resultados) são conteúdo de EXEMPLO — não são reais. Substitua pelos
// depoimentos e números verdadeiros de cada operação antes de considerar
// essas seções prontas para o público. Publicar depoimento ou resultado
// fabricado como se fosse real é propaganda enganosa.
// ============================================================

export const LINKS = {
  whatsapp: 'https://wa.me/5548991221256?text=Ol%C3%A1!%20Quero%20saber%20mais%20sobre%20o%20Grupo%20MK.',
  whatsappReuniao: `https://wa.me/5548991221256?text=${encodeURIComponent('Olá! Quero agendar uma reunião com o Grupo MK para conhecer as soluções. Quais horários vocês têm disponíveis?')}`,
  email: 'contato@mksistemas.com.br',
  instagram: '@mksistemas.com.br',
};

export interface Brand {
  slug: string;
  name: string;
  /** Estilo do wordmark (imita as duas cores da logo real, enquanto o
   *  arquivo de imagem não é adicionado — ver public/logos/). `stroke1`
   *  contorna a parte 1 (ex.: preto sobre fundo escuro precisa de contorno
   *  claro pra não sumir). */
  wordmark: {
    part1: string;
    part2: string;
    color1: string;
    color2: string;
    stroke1?: string;
    /** Variantes pro tema claro. Sem elas, cai no valor do tema escuro —
     *  o que quebra pra marcas com part1/part2 claros (branco), por isso
     *  arenahub/mk-core/mk-sport-store definem a sua. */
    color1Light?: string;
    color2Light?: string;
    stroke1Light?: string;
  };
  tagline: string;
  description: string;
  category: string;
  services: string[];
  href: string | null; // null = sem link próprio ainda
  accent: string;
  /** Cor de texto legível sobre `accent` (branco pra acentos escuros/saturados, preto pra acentos claros). */
  ctaText: string;
  /** Fundo da página dedicada da marca no tema escuro — combina com a logo real. */
  pageBg: string;
  /** Fundo da página dedicada da marca no tema claro. */
  pageBgLight: string;
  /** Variante do `accent` usada como cor de TEXTO/ícone sobre o fundo claro,
   *  quando o accent original não tem contraste suficiente em cima de branco
   *  (ex.: prata/ciano claro). Se ausente, usa `accent` mesmo. */
  accentTextLight?: string;
}

/** Cor do accent pra usar como TEXTO/ícone, considerando o tema ativo. */
export function accentText(brand: Brand, theme: 'light' | 'dark'): string {
  return theme === 'light' ? (brand.accentTextLight ?? brand.accent) : brand.accent;
}

/** Fundo da página dedicada da marca, considerando o tema ativo. */
export function pageBg(brand: Brand, theme: 'light' | 'dark'): string {
  return theme === 'light' ? brand.pageBgLight : brand.pageBg;
}

export const BRANDS: Brand[] = [
  {
    slug: 'arenahub',
    name: 'MK Arena',
    wordmark: { part1: 'MK', part2: 'Arena', color1: '#F8F8F8', color2: '#B80000', color1Light: '#0A0A0A' },
    tagline: 'Gestão para arenas e quadras esportivas',
    description: 'Sistema completo de agendamento, comandas, financeiro e mensalistas para donos de arena — a quadra no automático, do agendamento online ao caixa do bar.',
    category: 'Software para arenas',
    services: ['Agendamento online', 'Comandas e bar', 'Financeiro', 'Mensalistas'],
    href: 'https://www.grupomksistemas.com.br',
    accent: '#B80000',
    ctaText: '#F8F8F8',
    pageBg: '#0A0A0A',
    pageBgLight: '#F8F8F8',
  },
  {
    slug: 'mk-core',
    name: 'MK Core',
    wordmark: { part1: 'MK', part2: 'Core', color1: '#F8F8F8', color2: '#22D3EE', color1Light: '#0A0A0A', color2Light: '#0E7490' },
    tagline: 'Posicionamento digital',
    description: 'Sites, presença digital e automação com IA para negócios que precisam de uma operação online que realmente converte — do site à automação de atendimento.',
    category: 'Tecnologia & Inteligência Artificial',
    services: ['CRMs personalizados', 'Sites e landing pages', 'Identidade visual', 'Automação com IA', 'Agentes de IA', 'SaaS'],
    href: null,
    accent: '#22D3EE',
    accentTextLight: '#0E7490',
    ctaText: '#0A0A0A',
    pageBg: '#060B1A',
    pageBgLight: '#F3FBFD',
  },
  {
    slug: 'mk-scale',
    name: 'MK Growth',
    wordmark: { part1: 'MK', part2: 'Growth', color1: '#0A0A0A', color2: '#E8262F', stroke1: '#F8F8F8' },
    tagline: 'Tráfego pago e marketing digital',
    description: 'Gestão de tráfego pago (Meta Ads, Google Ads) e marketing digital para escalar aquisição de cliente com previsibilidade.',
    category: 'Marketing & Growth',
    services: ['Meta Ads', 'Google Ads', 'Marketing digital', 'Otimização de conversão'],
    href: null,
    accent: '#E8262F',
    ctaText: '#F8F8F8',
    pageBg: '#111214',
    pageBgLight: '#FCF4F4',
  },
  {
    slug: 'mk-sport-store',
    name: 'MK Sport Store',
    wordmark: { part1: 'MK-Sport', part2: 'Store', color1: '#F8F8F8', color2: '#F8F8F8', color1Light: '#0A0A0A', color2Light: '#0A0A0A' },
    tagline: 'E-commerce esportivo e fitness',
    description: 'Loja online de artigos esportivos e fitness para atletas — do equipamento ao suplemento, numa experiência de compra pensada pra quem treina.',
    category: 'Sports Commerce',
    services: ['Artigos esportivos', 'Linha fitness', 'Curadoria pra atleta', 'Entrega nacional'],
    href: null,
    accent: '#D4D4D8',
    accentTextLight: '#0A0A0A',
    ctaText: '#0A0A0A',
    pageBg: '#1C1C1E',
    pageBgLight: '#F5F5F6',
  },
];

export interface ResultItem {
  brandSlug: string;
  stat: string;
  label: string;
  /** true = número de EXEMPLO, ainda sem dado real por trás. false = número
   *  já publicado hoje na comunicação real da operação. */
  placeholder: boolean;
}

// Resultados por operação. Os marcados como `placeholder: false` já são
// números reais usados na comunicação atual do ArenaHub (landing page). Os
// demais são EXEMPLO — troque pelos números reais de cada operação antes
// de divulgar.
export const RESULTS: ResultItem[] = [
  { brandSlug: 'arenahub', stat: '+45', label: 'clientes ativos', placeholder: false },
  { brandSlug: 'arenahub', stat: '+65%', label: 'aumento médio de faturamento', placeholder: false },
  { brandSlug: 'arenahub', stat: '+89%', label: 'de confirmação de agendamento', placeholder: false },
  { brandSlug: 'arenahub', stat: '+89%', label: 'ocupação das quadras', placeholder: false },
  { brandSlug: 'arenahub', stat: '5min', label: 'é o tempo médio para agendamento', placeholder: false },
  { brandSlug: 'mk-core', stat: '+25', label: 'clientes ativos', placeholder: false },
  { brandSlug: 'mk-core', stat: '+80%', label: 'aumento na visibilidade das quadras', placeholder: false },
  { brandSlug: 'mk-core', stat: '+98%', label: 'tempo de resposta reduzido com autoatendimento', placeholder: false },
  { brandSlug: 'mk-scale', stat: '+35', label: 'clientes ativos', placeholder: false },
  { brandSlug: 'mk-scale', stat: '+78%', label: 'aumento de reconhecimento em redes sociais', placeholder: false },
  { brandSlug: 'mk-scale', stat: '+68%', label: 'aumento de lucro em 3 meses', placeholder: false },
  { brandSlug: 'mk-sport-store', stat: '+25', label: 'clientes com o combo MK — contrataram todas as nossas áreas', placeholder: false },
  { brandSlug: 'mk-sport-store', stat: '+45', label: 'arenas clientes', placeholder: false },
  { brandSlug: 'mk-sport-store', stat: '+120', label: 'atletas usando produtos MK Sport', placeholder: false },
];

export interface Testimonial {
  name: string;
  role: string;
  brandSlug: string;
  quote: string;
  /** true = depoimento de EXEMPLO. false = depoimento real já usado hoje
   *  na comunicação da operação. */
  placeholder: boolean;
}

// Depoimentos por operação. O(s) do ArenaHub marcados `placeholder: false`
// já são depoimentos reais usados na landing page atual (anonimizados por
// tipo de negócio, como já eram lá). Os demais são EXEMPLO — troque pelos
// depoimentos reais de clientes antes de publicar.
export const TESTIMONIALS: Testimonial[] = [
  {
    name: 'Dono de arena',
    role: 'Beach tennis',
    brandSlug: 'arenahub',
    quote: 'Antes eu vivia no WhatsApp confirmando horário. Com o agendamento automático, o cliente reserva sozinho e eu só apareço pra abrir a quadra.',
    placeholder: false,
  },
  {
    name: 'Gestora de quadras',
    role: 'Futebol society',
    brandSlug: 'arenahub',
    quote: 'O controle financeiro mudou a rotina. O sistema mostra quem pagou e quem não pagou — sem constrangimento, sem esquecimento.',
    placeholder: false,
  },
  {
    name: 'Depoimento de exemplo',
    role: 'Substitua por um professor real que dá aula numa arena cliente',
    brandSlug: 'arenahub',
    quote: 'Espaço reservado para o depoimento real de um professor/instrutor que usa o MK Arena — troque este texto antes de publicar.',
    placeholder: true,
  },
  {
    name: 'Depoimento de exemplo',
    role: 'Substitua por um cliente real da MK Core',
    brandSlug: 'mk-core',
    quote: 'Espaço reservado para um depoimento real de um cliente da MK Core — troque este texto antes de publicar.',
    placeholder: true,
  },
  {
    name: 'Depoimento de exemplo',
    role: 'Substitua por um cliente real da MK Growth',
    brandSlug: 'mk-scale',
    quote: 'Espaço reservado para um depoimento real de um cliente da MK Growth — troque este texto antes de publicar.',
    placeholder: true,
  },
  {
    name: 'Depoimento de exemplo',
    role: 'Substitua por um cliente real da MK Sport Store',
    brandSlug: 'mk-sport-store',
    quote: 'Espaço reservado para um depoimento real de um cliente da MK Sport Store — troque este texto antes de publicar.',
    placeholder: true,
  },
  {
    name: 'Depoimento de exemplo',
    role: 'Substitua por um atleta real que compra na MK Sport Store',
    brandSlug: 'mk-sport-store',
    quote: 'Espaço reservado para o depoimento real de um atleta cliente da MK Sport Store — troque este texto antes de publicar.',
    placeholder: true,
  },
];

// Premissa do grupo: trazer tecnologia pra arena e alavancar o resultado
// dela em 4 frentes, uma por operação.
export const PREMISE = {
  statement: 'Nossa premissa é trazer tecnologia para as arenas e alavancar os resultados com gestão, posicionamento, escala e material.',
  pillars: [
    { word: 'Gestão', brandSlug: 'arenahub' },
    { word: 'Posicionamento', brandSlug: 'mk-core' },
    { word: 'Escala', brandSlug: 'mk-scale' },
    { word: 'Material', brandSlug: 'mk-sport-store' },
  ],
};

export const ABOUT = {
  mission: 'Trazer tecnologia para as arenas esportivas e alavancar o resultado delas em quatro frentes: gestão, posicionamento, escala e material — cada uma resolvida por uma operação do grupo.',
  pillars: [
    { title: 'Produto', description: 'Cada operação do grupo nasce de um problema concreto de um tipo de negócio — não de uma ideia genérica.' },
    { title: 'Execução', description: 'Time enxuto, decisão rápida, entrega contínua — preferimos lançar e melhorar a planejar demais.' },
    { title: 'Longo prazo', description: 'Relação com cliente pensada pra durar — suporte de verdade, não só venda.' },
  ],
};
