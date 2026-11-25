import { z } from 'zod'

const envSchema = z.object({
  // Trata NODE_ENV vazio/ausente como não-definido → assume 'production'.
  // (Railway às vezes injeta NODE_ENV="" , o que quebrava o enum e derrubava o boot.)
  NODE_ENV: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() !== '' ? v : undefined),
    z.enum(['development', 'production', 'test']).default('production'),
  ),
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  // Chave dedicada para criptografar segredos em repouso (client secret e
  // refresh token do Gmail — ver utils/crypto.ts). Opcional: sem ela, cai de
  // volta no JWT_SECRET para não quebrar segredos já criptografados em
  // produção antes desta variável ser configurada.
  ENCRYPTION_KEY: z.string().min(32).optional(),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  // URL pública fixa do backend (ex: https://api.grupomksistemas.com.br). Usada
  // para montar redirect_uri de OAuth em vez de confiar no header Host da
  // requisição. Opcional: sem ela, cai de volta no host da requisição.
  BACKEND_URL: z.string().optional(),
  // Lista de origens permitidas no CORS, separadas por vírgula. Se vazio,
  // libera todas (dev). Em produção, defina com os domínios do seu frontend.
  CORS_ORIGINS: z.string().optional(),
  // SMS (Twilio) — optional; recovery SMS will fail gracefully if not set
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM_NUMBER: z.string().optional(),
  GOOGLE_PLACES_API_KEY: z.string().optional(),
  TAVILY_API_KEY: z.string().optional(),
  PLACES_MOCK: z.enum(['true','false']).default('false'),
  // Orçamento INTERNO das APIs externas (conservador, ≠ limite do provedor). SEM default de franquia: sem a janela
  // obrigatória (ver api-quota.service.ts → REQUIRED_WINDOWS) o provedor fica BLOQUEADO, nunca sem teto.
  // Google Places = DUAS operações/SKUs com orçamentos e contadores SEPARADOS (a margem de segurança vale por operação):
  //  - Text Search PRO (places:searchText só com campos Pro: id, nome, endereço, status, tipos, link) — franquia documentada 5.000/mês;
  //  - Place Details ENTERPRISE (telefone, website, nota, nº de avaliações) — franquia documentada 1.000/mês.
  // Sem a janela obrigatória cada operação fica BLOQUEADA. O ciclo/fuso/"compartilhado" (GOOGLE_PLACES_QUOTA_*) vale para as duas.
  GOOGLE_TEXT_SEARCH_PRO_HOURLY_BUDGET: z.coerce.number().int().positive().optional(),
  GOOGLE_TEXT_SEARCH_PRO_DAILY_BUDGET: z.coerce.number().int().positive().optional(),
  GOOGLE_TEXT_SEARCH_PRO_MONTHLY_BUDGET: z.coerce.number().int().positive().optional(),
  GOOGLE_PLACE_DETAILS_ENTERPRISE_HOURLY_BUDGET: z.coerce.number().int().positive().optional(),
  GOOGLE_PLACE_DETAILS_ENTERPRISE_DAILY_BUDGET: z.coerce.number().int().positive().optional(),
  GOOGLE_PLACE_DETAILS_ENTERPRISE_MONTHLY_BUDGET: z.coerce.number().int().positive().optional(),
  GOOGLE_TEXT_SEARCH_PRO_EXTERNAL_RESERVED: z.coerce.number().int().min(0).optional(),
  GOOGLE_PLACE_DETAILS_ENTERPRISE_EXTERNAL_RESERVED: z.coerce.number().int().min(0).optional(),
  GOOGLE_TEXT_SEARCH_PRO_PRIOR_USAGE: z.coerce.number().int().min(0).optional(),
  GOOGLE_TEXT_SEARCH_PRO_PRIOR_USAGE_UNTIL: z.string().optional(),
  GOOGLE_PLACE_DETAILS_ENTERPRISE_PRIOR_USAGE: z.coerce.number().int().min(0).optional(),
  GOOGLE_PLACE_DETAILS_ENTERPRISE_PRIOR_USAGE_UNTIL: z.string().optional(),
  GOOGLE_TEXT_SEARCH_PRO_MAX_CALLS_PER_RUN: z.coerce.number().int().positive().default(10), // por clique em Buscar
  GOOGLE_PLACE_DETAILS_ENTERPRISE_MAX_CALLS_PER_RUN: z.coerce.number().int().positive().default(20), // por lote do worker
  GOOGLE_DETAILS_ENRICH_MAX_PER_REQUEST: z.coerce.number().int().min(1).default(25), // leads enfileirados para Details por clique em Enriquecer
  TAVILY_HOURLY_BUDGET: z.coerce.number().int().positive().optional(),
  TAVILY_DAILY_BUDGET: z.coerce.number().int().positive().optional(),
  TAVILY_MONTHLY_BUDGET: z.coerce.number().int().positive().optional(),
  META_HOURLY_BUDGET: z.coerce.number().int().positive().optional(),
  META_DAILY_BUDGET: z.coerce.number().int().positive().optional(),
  META_MONTHLY_BUDGET: z.coerce.number().int().positive().optional(),
  API_QUOTA_SAFETY_PERCENT: z.coerce.number().min(0).max(90).default(10), // % de cada janela reservado (não gasta)
  // Consumo FORA deste backend com a mesma chave/conta (outros apps, console do provedor): não observável aqui,
  // então é descontado da janela mensal. Informe um valor conservador se a chave é compartilhada.
  TAVILY_EXTERNAL_RESERVED: z.coerce.number().int().min(0).optional(),
  // A chave/projeto é compartilhado com outras aplicações? 'true' EXIGE *_EXTERNAL_RESERVED explícito (chaves diferentes
  // nem sempre são franquias independentes: o limite pode ser por projeto, conta de cobrança ou organização).
  GOOGLE_PLACES_QUOTA_SHARED: z.enum(['true', 'false']).default('false'),
  TAVILY_QUOTA_SHARED: z.enum(['true', 'false']).default('false'),
  // CICLO de reset do provedor (OBRIGATÓRIO por provedor — confira no console e documente; sem isso o provedor fica BLOQUEADO):
  //   FIXED             janelas de calendário no fuso *_QUOTA_TZ (hora UTC; dia e mês no fuso)
  //   ANCHOR_DAY:<1-28> ciclo mensal que reinicia no dia N, 00:00 no fuso *_QUOTA_TZ (ex.: dia de cobrança)  [só mensal]
  //   ROLLING           limite móvel: soma dos últimos 60 min / 24 h / 30 dias (política conservadora: nunca libera antes)
  GOOGLE_PLACES_QUOTA_RESET: z.string().optional(),
  TAVILY_QUOTA_RESET: z.string().optional(),
  META_QUOTA_RESET: z.string().optional(),
  GOOGLE_PLACES_QUOTA_TZ: z.string().default('UTC'),
  TAVILY_QUOTA_TZ: z.string().default('UTC'),
  META_QUOTA_TZ: z.string().default('UTC'),
  // Consumo ANTERIOR à implantação do contador (ou fora dele) ainda dentro da janela do provedor: descontado do mensal
  // até *_PRIOR_USAGE_UNTIL (ISO; quando esse consumo sai da janela do provedor). Os dois campos juntos ou nenhum.
  TAVILY_PRIOR_USAGE: z.coerce.number().int().min(0).optional(),
  TAVILY_PRIOR_USAGE_UNTIL: z.string().optional(),
  GOOGLE_EVIDENCE_TTL_HOURS: z.coerce.number().positive().default(720), // vigência da evidência do campo websiteUri (confira os termos do Google sobre armazenar conteúdo)
  // Tetos extras: por execução (lote do worker) e por operação. JSON: {"TAVILY:SEARCH_BASIC":{"D":20,"M":900}}
  TAVILY_MAX_CALLS_PER_RUN: z.coerce.number().int().positive().default(30),
  META_MAX_CALLS_PER_RUN: z.coerce.number().int().positive().default(60),
  API_OPERATION_BUDGETS: z.string().optional(),
  // Franquias gratuitas DOCUMENTADAS (Google: Text Search Enterprise 1.000/mês; Tavily: 1.000 créditos/mês) funcionam como
  // teto duro. Só passe de 'true' se a conta tem plano pago/crédito assumido conscientemente.
  API_QUOTA_ALLOW_ABOVE_DOCUMENTED_CAP: z.enum(['true', 'false']).default('false'),
  // Google Places: expansão de query e paginação (defaults = mesmo custo de antes: 1 chamada por cidade)
  MAX_GOOGLE_QUERIES_PER_CITY: z.coerce.number().int().min(1).default(2), // query principal + aliases do nicho
  MAX_GOOGLE_PAGES_PER_QUERY: z.coerce.number().int().min(1).max(3).default(1),
  MAX_GOOGLE_REQUESTS_PER_SEARCH: z.coerce.number().int().min(1).default(10), // teto por clique em "Buscar" (todas as cidades)
  GOOGLE_EXPANSION_MIN_NEW: z.coerce.number().int().min(1).default(2), // alias que traz menos placeIds novos que isso encerra a expansão
  // Tavily
  // Páginas internas (contato/sobre/unidades) lidas por candidato quando a página inicial é acessível mas insuficiente (HTTP grátis).
  MAX_INTERNAL_PAGES_PER_CANDIDATE: z.coerce.number().int().min(0).max(5).default(3),
  MAX_TAVILY_SEARCHES_PER_LEAD: z.coerce.number().int().min(1).max(4).default(3),
  // Cache persistente por consulta normalizada (positivo/negativo com validades próprias). 0 = sem cache.
  SEARCH_CACHE_TTL_HOURS: z.coerce.number().min(0).default(168),
  SEARCH_CACHE_NEGATIVE_TTL_HOURS: z.coerce.number().min(0).default(168),
  META_CACHE_TTL_HOURS: z.coerce.number().min(0).default(720),
  META_CACHE_NEGATIVE_TTL_HOURS: z.coerce.number().min(0).default(720),
  PLACES_CACHE_TTL_HOURS: z.coerce.number().min(0).default(0),
  SITE_FACTS_TTL_HOURS: z.coerce.number().positive().default(168), // páginas de site: HTTP é grátis, mas não refaz toda hora
  // Worker persistente da investigação
  INVESTIGATION_WORKER: z.enum(['true', 'false']).default('true'),
  INVESTIGATION_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(3),
  INVESTIGATION_POLL_MS: z.coerce.number().int().min(1000).default(15000),
  INVESTIGATION_LEASE_MS: z.coerce.number().int().min(30000).default(300000),
  INVESTIGATION_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
  INVESTIGATION_BACKOFF_BASE_SEC: z.coerce.number().int().min(5).default(60),
  // Chave da integração CRM MK -> ArenaHub (POST /api/integrations/crm/provision, header x-api-key).
  // Opcional: sem ela a rota responde 503 DISABLED. Vazio é tratado como não-definido.
  CRM_PROVISION_API_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() !== '' ? v : undefined),
    z.string().min(32).optional(),
  ),
  // ArenaHub -> CRM MK: tickets de suporte das arenas e leads do formulário do site.
  // CRM_URL = endereço do backend do CRM (sem /api); CRM_INBOUND_API_KEY = SUPPORT_INBOUND_API_KEY do CRM.
  // Sem as duas, nada é enviado (os tickets continuam gravados aqui e são reenviados quando configurar).
  CRM_URL: z.preprocess((v) => (typeof v === 'string' && v.trim() !== '' ? v : undefined), z.string().url().optional()),
  CRM_INBOUND_API_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() !== '' ? v : undefined),
    z.string().min(32).optional(),
  ),
  // WhatsApp oficial (Meta Cloud API): número ÚNICO da plataforma que notifica dono e cliente de todas as arenas.
  // Alternativa ao cadastro pelo painel (PUT /api/integrations/crm/admin/integrations/whatsapp-cloud); o painel tem prioridade.
  WHATSAPP_CLOUD_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_CLOUD_ACCESS_TOKEN: z.string().optional(),
  // Template aprovado (1 variável no corpo) para quando a janela de 24h do cliente está fechada.
  WHATSAPP_CLOUD_FALLBACK_TEMPLATE: z.string().optional(),
  WHATSAPP_CLOUD_FALLBACK_LANG: z.string().default('pt_BR'),
  // Painel do CRM (frontend): destino do navegador ao fim do OAuth do Gmail global.
  CRM_FRONTEND_URL: z.preprocess((v) => (typeof v === 'string' && v.trim() !== '' ? v : undefined), z.string().url().optional()),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors)
  process.exit(1)
}

// Em produção, CORS_ORIGINS é obrigatório — sem ela o CORS ficaria aberto
// para qualquer origem (fail-open), o que só é seguro em desenvolvimento.
if (parsed.data.NODE_ENV === 'production' && !parsed.data.CORS_ORIGINS) {
  console.error('Invalid environment variables: CORS_ORIGINS é obrigatório em produção')
  process.exit(1)
}

export const env = parsed.data
