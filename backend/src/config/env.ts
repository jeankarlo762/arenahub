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
  // ZapSign (assinatura eletrônica de contratos) — optional até configurar.
  ZAPSIGN_API_TOKEN: z.string().optional(),
  GOOGLE_PLACES_API_KEY: z.string().optional(),
  TAVILY_API_KEY: z.string().optional(),
  PLACES_MOCK: z.enum(['true','false']).default('false'),
  ZAPSIGN_BASE_URL: z.string().default('https://api.zapsign.com.br/api/v1'),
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
