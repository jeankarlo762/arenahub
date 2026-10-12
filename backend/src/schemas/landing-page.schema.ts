import { z } from 'zod'

// Slug validado igual ao padrão já usado no link de agendamento: minúsculas,
// números e hífen, 3-40 caracteres.
const slugSchema = z
  .string()
  .min(3, 'Mínimo de 3 caracteres')
  .max(40, 'Máximo de 40 caracteres')
  .regex(/^[a-z0-9-]+$/, 'Use apenas letras minúsculas, números e hífen')

const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato hexadecimal (#RRGGBB)')

const differentialSchema = z.object({
  title: z.string().min(1, 'Título obrigatório').max(80),
  description: z.string().max(200),
})

const testimonialSchema = z.object({
  text: z.string().min(1, 'Depoimento obrigatório').max(500),
  author: z.string().min(1, 'Nome/referência obrigatório').max(80),
})

export const updateLandingPageSchema = z.object({
  landingSlug: slugSchema.optional().nullable(),
  heroTitle: z.string().max(120).optional().nullable(),
  heroSubtitle: z.string().max(200).optional().nullable(),
  aboutText: z.string().max(4000).optional().nullable(),
  themeColor: hexColorSchema.optional().nullable(),
  ctaLabel: z.string().max(60).optional().nullable(),
  contactPhone: z.string().max(30).optional().nullable(),
  contactEmail: z.string().email('E-mail inválido').max(150).optional().nullable().or(z.literal('')),
  instagram: z.string().max(120).optional().nullable(),
  whatsapp: z.string().max(30).optional().nullable(),
  address: z.string().max(200).optional().nullable(),
  showCourtsHighlight: z.boolean().optional(),
  differentials: z.array(differentialSchema).max(6).optional(),
  testimonials: z.array(testimonialSchema).max(6).optional(),
})

// Upload de imagem: mesmo padrão de createCourtPhotoSchema — base64 já
// redimensionado no navegador, tamanho/mime validados no service.
export const addLandingPageAssetSchema = z.object({
  kind: z.enum(['HERO', 'GALLERY', 'LOGO', 'ABOUT', 'DIFFERENTIALS']),
  data: z.string().min(1, 'Arquivo obrigatório'),
  mimeType: z.string().min(1, 'Tipo do arquivo obrigatório'),
})

export const setLandingModeSchema = z.object({
  mode: z.enum(['BUILDER', 'IMPORTED']),
})

export type UpdateLandingPageInput = z.infer<typeof updateLandingPageSchema>
export type AddLandingPageAssetInput = z.infer<typeof addLandingPageAssetSchema>
