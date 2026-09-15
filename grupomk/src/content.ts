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
  email: 'contato@mksistemas.com.br',
  instagram: '@mksistemas.com.br',
};

export interface Brand {
  slug: string;
  name: string;
  /** Estilo do wordmark (imita as duas cores da logo real, enquanto o
   *  arquivo de imagem não é adicionado — ver public/logos/). */
  wordmark: { part1: string; part2: string; color1: string; color2: string };
  tagline: string;
  description: string;
  category: string;
  services: string[];
  href: string | null; // null = sem link próprio ainda
  accent: string;
  /** Cor de texto legível sobre `accent` (branco pra acentos escuros/saturados, preto pra acentos claros). */
  ctaText: string;
  /** Fundo da página dedicada da marca — combina com a logo real. */
  pageBg: string;
}

export const BRANDS: Brand[] = [
  {
    slug: 'arenahub',
    name: 'ArenaHub',
    wordmark: { part1: 'Arena', part2: 'Hub', color1: '#F8F8F8', color2: '#B80000' },
    tagline: 'Gestão para arenas e quadras esportivas',
    description: 'Sistema completo de agendamento, comandas, financeiro e mensalistas para donos de arena — a quadra no automático, do agendamento online ao caixa do bar.',
    category: 'Software de gestão',
    services: ['Agendamento online', 'Comandas e bar', 'Financeiro', 'Mensalistas'],
    href: 'https://www.grupomksistemas.com.br',
    accent: '#B80000',
    ctaText: '#F8F8F8',
    pageBg: '#0A0A0A',
  },
  {
    slug: 'mk-core',
    name: 'MK Core',
    wordmark: { part1: 'MK', part2: 'Core', color1: '#F8F8F8', color2: '#22D3EE' },
    tagline: 'Posicionamento digital',
    description: 'Sites, presença digital e automação com IA para negócios que precisam de uma operação online que realmente converte — do site à automação de atendimento.',
    category: 'Sites & automação com IA',
    services: ['Sites institucionais', 'Landing pages', 'Automação com IA', 'Atendimento automatizado'],
    href: null,
    accent: '#22D3EE',
    ctaText: '#0A0A0A',
    pageBg: '#060B1A',
  },
  {
    slug: 'mk-scale',
    name: 'MK Scale',
    wordmark: { part1: 'MK', part2: 'Scale', color1: '#0A0A0A', color2: '#E8262F' },
    tagline: 'Tráfego pago e marketing digital',
    description: 'Gestão de tráfego pago (Meta Ads, Google Ads) e marketing digital para escalar aquisição de cliente com previsibilidade.',
    category: 'Meta Ads & Google Ads',
    services: ['Meta Ads', 'Google Ads', 'Marketing digital', 'Otimização de conversão'],
    href: null,
    accent: '#E8262F',
    ctaText: '#F8F8F8',
    pageBg: '#111214',
  },
  {
    slug: 'mk-sport-store',
    name: 'MK Sport Store',
    wordmark: { part1: 'MK-Sport', part2: 'Store', color1: '#F8F8F8', color2: '#F8F8F8' },
    tagline: 'E-commerce esportivo e fitness',
    description: 'Loja online de artigos esportivos e fitness para atletas — do equipamento ao suplemento, numa experiência de compra pensada pra quem treina.',
    category: 'E-commerce',
    services: ['Artigos esportivos', 'Linha fitness', 'Curadoria pra atleta', 'Entrega nacional'],
    href: null,
    accent: '#D4D4D8',
    ctaText: '#0A0A0A',
    pageBg: '#1C1C1E',
  },
];

export interface ResultItem {
  brandSlug: string;
  stat: string;
  label: string;
  placeholder: true;
}

// Resultados de EXEMPLO — troque pelos números reais de cada operação.
export const RESULTS: ResultItem[] = [
  { brandSlug: 'arenahub', stat: '+00%', label: 'aumento médio de ocupação das arenas clientes (exemplo)', placeholder: true },
  { brandSlug: 'mk-core', stat: '00', label: 'sites/automações entregues (exemplo)', placeholder: true },
  { brandSlug: 'mk-scale', stat: '00x', label: 'retorno médio sobre investimento em mídia (exemplo)', placeholder: true },
  { brandSlug: 'mk-sport-store', stat: '00%', label: 'crescimento de vendas no período (exemplo)', placeholder: true },
];

export interface Testimonial {
  name: string;
  role: string;
  brandSlug: string;
  quote: string;
  placeholder: true;
}

// Depoimentos de EXEMPLO — troque pelos depoimentos reais de clientes antes
// de publicar. Nomes/cargos abaixo são fictícios de propósito.
export const TESTIMONIALS: Testimonial[] = [
  {
    name: 'Depoimento de exemplo',
    role: 'Substitua por um cliente real da ArenaHub',
    brandSlug: 'arenahub',
    quote: 'Espaço reservado para um depoimento real de um cliente da ArenaHub — troque este texto antes de publicar.',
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
    role: 'Substitua por um cliente real da MK Scale',
    brandSlug: 'mk-scale',
    quote: 'Espaço reservado para um depoimento real de um cliente da MK Scale — troque este texto antes de publicar.',
    placeholder: true,
  },
];

export const ABOUT = {
  mission: 'Construir e operar produtos digitais que resolvem um problema real de quem empreende — da gestão de um negócio físico à presença e aquisição de clientes online.',
  pillars: [
    { title: 'Produto', description: 'Cada operação do grupo nasce de um problema concreto de um tipo de negócio — não de uma ideia genérica.' },
    { title: 'Execução', description: 'Time enxuto, decisão rápida, entrega contínua — preferimos lançar e melhorar a planejar demais.' },
    { title: 'Longo prazo', description: 'Relação com cliente pensada pra durar — suporte de verdade, não só venda.' },
  ],
};
