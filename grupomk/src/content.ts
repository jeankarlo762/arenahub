// ============================================================
// Grupo MK + Arena Hub — conteúdo centralizado da landing page.
// Edite aqui para atualizar textos, links e listas.
//
// Regra: só publique número, resultado ou depoimento que seja real.
// ============================================================

const WHATSAPP_NUMBER = '5548991221256';

export function waLink(text: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export const LINKS = {
  whatsapp: waLink('Olá! Quero conhecer o Arena Hub do Grupo MK.'),
  demo: waLink('Olá! Quero agendar uma demonstração do Arena Hub para a minha arena. Quais horários vocês têm?'),
  app: 'https://arenahub.grupomksistemas.com.br',
  email: 'contato@mksistemas.com.br',
  instagramHandle: '@grupomk.com.br',
  instagramUrl: 'https://www.instagram.com/grupomk.com.br/',
  video: 'https://www.youtube-nocookie.com/embed/4n8Fc88jMEQ',
  presentation: '/video/arena-hub-apresentacao.mp4',
  presentationPoster: '/video/arena-hub-apresentacao-capa.jpg',
};

export const NAV = [
  { label: 'Arena Hub', id: 'apresentacao' },
  { label: 'Funcionalidades', id: 'funcionalidades' },
  { label: 'Reserva online', id: 'reserva-online' },
  { label: 'Como funciona', id: 'como-funciona' },
  { label: 'Grupo MK', id: 'grupo-mk' },
  { label: 'Dúvidas', id: 'duvidas' },
];

export const HERO_POINTS = ['Sem app pra instalar', 'Funciona no celular', 'Sem fidelidade'];

export const PROBLEMS = [
  'Dois times confirmados no mesmo horário',
  'Cliente que "confirmou" no WhatsApp e não apareceu',
  'Comanda perdida no fim de uma noite cheia',
  'Agenda que só você entende — e para quando você some',
];

export const SOLUTIONS = [
  'Agenda por quadra que bloqueia conflito sozinha',
  'Reserva com sinal pago no Pix antes de ocupar o horário',
  'Comanda no celular, ligada ao caixa e ao bar',
  'Tudo no painel: qualquer pessoa da equipe opera',
];

export type FeatureIcon =
  | 'CalendarDays' | 'Link2' | 'MessageCircle' | 'LayoutGrid' | 'Users' | 'Repeat'
  | 'Receipt' | 'Trophy' | 'Wallet' | 'BarChart3' | 'Palette' | 'ShieldCheck';

export const FEATURES: { icon: FeatureIcon; title: string; text: string }[] = [
  { icon: 'CalendarDays', title: 'Agendamentos', text: 'Agenda por quadra, sem conflito de horário, com modo padrão e rotativo (várias pessoas no mesmo horário).' },
  { icon: 'Link2', title: 'Link público de reserva', text: 'O cliente escolhe quadra e horário e reserva sozinho, sem app e sem criar conta.' },
  { icon: 'MessageCircle', title: 'WhatsApp automático', text: 'Confirmação enviada na hora com quadra, dia, horário e valor.' },
  { icon: 'LayoutGrid', title: 'Quadras', text: 'Modalidade, preço por horário, duração, foto e horário de funcionamento de cada quadra.' },
  { icon: 'Users', title: 'Clientes', text: 'Cadastro automático ao reservar, com histórico de reservas, consumo e total gasto.' },
  { icon: 'Repeat', title: 'Mensalistas', text: 'Horário fixo, planos e controle de mensalidade com alerta de quem está em atraso.' },
  { icon: 'Receipt', title: 'Comandas e bar', text: 'Produtos, comandas por cliente ou mesa e pagamento dividido, tudo ligado ao caixa.' },
  { icon: 'Trophy', title: 'Torneios', text: 'Individual, duplas ou times, com chaveamento automático e Modo TV para o telão.' },
  { icon: 'Wallet', title: 'Financeiro', text: 'Entradas e saídas por origem, taxas por forma de pagamento e o que está pago ou pendente.' },
  { icon: 'BarChart3', title: 'Relatórios', text: 'Receita, ocupação por quadra e horário, ranking de produtos e mensalistas ativos.' },
  { icon: 'Palette', title: 'A cara da sua arena', text: 'Logo e cores da sua arena no painel e no link de reserva.' },
  { icon: 'ShieldCheck', title: 'Acessos e auditoria', text: 'Perfis de administrador e operador, registro das ações e dados isolados por arena (LGPD).' },
];

export const PUBLIC_LINK_POINTS = [
  { title: 'Sinal no Pix antes de ocupar o horário', text: 'Você define a porcentagem (ex.: 30%) e o horário só fica reservado depois do pagamento.' },
  { title: 'O dinheiro cai direto na sua conta', text: 'O Pix vai para a conta da arena — o Grupo MK não fica no meio do seu recebimento.' },
  { title: 'Confirmação automática', text: 'Com a integração Asaas o pagamento é confirmado sozinho; se preferir, use sua chave Pix.' },
  { title: 'Aberto 24 horas', text: 'O cliente reserva às 23h de sábado sem te chamar — e a agenda amanhece cheia.' },
];

export const STEPS = [
  { title: 'Conversa e demonstração', text: 'Você mostra como sua arena funciona hoje e a gente apresenta o Arena Hub rodando.' },
  { title: 'Implantação com o nosso time', text: 'O Grupo MK cadastra quadras, horários, preços e a identidade da sua arena com você.' },
  { title: 'Link de reserva no ar', text: 'Você divulga o link no Instagram e no WhatsApp e os clientes começam a reservar sozinhos.' },
  { title: 'Operação no automático', text: 'Agenda, comandas e financeiro atualizados no painel — e suporte sempre que precisar.' },
];

export const BENEFITS = [
  { title: 'Mais horário vendido', text: 'Reserva online 24h e sinal no Pix reduzem horário vago e falta sem aviso.' },
  { title: 'Seu tempo de volta', text: 'Chega de confirmar reserva no WhatsApp, anotar comanda no papel e fechar caixa no chute.' },
  { title: 'Decisão com dado', text: 'Ocupação e faturamento por quadra e horário pra definir preço e promoção.' },
];

export const TESTIMONIALS = [
  {
    name: 'Dono de arena',
    role: 'Beach tennis',
    quote: 'Antes eu vivia no WhatsApp confirmando horário. Com o agendamento automático, o cliente reserva sozinho e eu só apareço pra abrir a quadra.',
  },
  {
    name: 'Gestora de quadras',
    role: 'Futebol society',
    quote: 'O controle financeiro mudou a rotina. O sistema mostra quem pagou e quem não pagou — sem constrangimento, sem esquecimento.',
  },
];

export const ABOUT = {
  text: 'O Grupo MK cria tecnologia para negócios que vivem de agenda e atendimento. O Arena Hub é o nosso produto principal: nasceu dentro da rotina de arenas esportivas e evolui toda semana com o que os donos de arena pedem.',
  pillars: [
    { title: 'Feito com quem usa', text: 'Cada configuração específica de uma arena vira opção liga/desliga para todas — o sistema cresce com os clientes.' },
    { title: 'Implantação acompanhada', text: 'Você não recebe só um login: a gente configura junto e entrega a arena funcionando.' },
    { title: 'Suporte de verdade', text: 'Time próximo, que responde rápido e conhece a operação de uma arena por dentro.' },
  ],
};

export const SPORTS = [
  { name: 'Beach tennis', image: '/sport/beach-tennis.jpg' },
  { name: 'Futevôlei', image: '/sport/futevolei.jpg' },
  { name: 'Vôlei de areia', image: '/sport/volei-de-areia.jpg' },
];

export const FAQ_ITEMS = [
  { question: 'Precisa instalar algum aplicativo?', answer: 'Não. O Arena Hub roda no navegador — para você no painel e para seus clientes na hora de reservar. Se quiser, dá pra instalar como app no celular.' },
  { question: 'Meus clientes precisam criar conta para reservar?', answer: 'Não. O cliente abre o link, escolhe o horário e confirma com dados mínimos.' },
  { question: 'Como o cliente paga a reserva?', answer: 'Pelo Pix, no próprio link. Você define a porcentagem do sinal e o valor vai direto para a conta da arena — com confirmação automática pela Asaas ou pela sua chave Pix.' },
  { question: 'Funciona para qualquer modalidade?', answer: 'Sim. Você cadastra cada quadra com a modalidade, o preço e a duração do horário — beach tennis, futevôlei, vôlei, society, padel, tênis e o que mais sua arena tiver.' },
  { question: 'Vocês ajudam a configurar?', answer: 'Sim. A implantação é feita com o time do Grupo MK: quadras, horários, preços, mensalistas e a identidade visual da sua arena.' },
  { question: 'Como funciona a cobrança?', answer: 'Mensalidade recorrente, sem fidelidade. Fale com a gente para saber o plano que se aplica à sua arena.' },
];
