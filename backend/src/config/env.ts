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
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  // Lista de origens permitidas no CORS, separadas por vírgula. Se vazio,
  // libera todas (dev). Em produção, defina com os domínios do seu frontend.
  CORS_ORIGINS: z.string().optional(),
  // SMS (Twilio) — optional; recovery SMS will fail gracefully if not set
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM_NUMBER: z.string().optional(),
  // ZapSign (assinatura eletrônica de contratos) — optional até configurar.
  ZAPSIGN_API_TOKEN: z.string().optional(),
  ZAPSIGN_BASE_URL: z.string().default('https://api.zapsign.com.br/api/v1'),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = parsed.data
