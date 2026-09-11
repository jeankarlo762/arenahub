// Tipos do módulo de Briefing público — espelham exatamente o schema Prisma
// (BriefingTemplate/BriefingField/BriefingResponse) e os schemas Zod do
// backend (backend/src/schemas/briefing.schema.ts).

export type BriefingTemplateType = 'CADASTRO' | 'TECNICO'

export type BriefingGenericFieldType =
  | 'TEXT' | 'TEXTAREA' | 'NUMBER' | 'SELECT' | 'MULTISELECT' | 'BOOLEAN' | 'DATE'

// Só válidos em templates type="TECNICO" — viram um bloco estruturado que
// alimenta o provisionamento real do tenant (ProvisionCourtInput etc.).
export type BriefingTecnicoFieldType =
  | 'COURTS_LIST' | 'BUSINESS_HOURS' | 'PAYMENT_FEES' | 'BAR_PRODUCTS'
  | 'USERS' | 'TIME_PERIODS' | 'COUPONS' | 'BAR_CATEGORIES' | 'PUBLIC_SLUG'

// Só válido em templates type="CADASTRO" — atualiza os dados do lead direto.
export type BriefingCadastroFieldType = 'BUSINESS_INFO'

export type BriefingSpecialFieldType = BriefingTecnicoFieldType | BriefingCadastroFieldType

export type BriefingFieldType = BriefingGenericFieldType | BriefingSpecialFieldType

export interface BriefingField {
  id: string
  templateId: string
  position: number
  label: string
  helpText: string | null
  fieldType: BriefingFieldType
  options: string | null // JSON array de strings — só SELECT/MULTISELECT
  required: boolean
  createdAt: string
  updatedAt: string
}

export interface BriefingTemplate {
  id: string
  type: BriefingTemplateType
  name: string
  active: boolean
  fields: BriefingField[]
  createdAt: string
  updatedAt: string
}

// GET /public/briefing/:token
export interface PublicBriefingData {
  lead: { arenaName: string; contactName: string }
  templates: { CADASTRO: BriefingTemplate | null; TECNICO: BriefingTemplate | null }
  answeredTypes: BriefingTemplateType[]
  // Técnico só libera depois do contrato assinado.
  technicalUnlocked: boolean
}

// ---------- Shapes dos 4 tipos especiais (só TECNICO) ----------
// Espelham EXATAMENTE ProvisionCourtInput/ProvisionBusinessHour/ProvisionFee/
// ProvisionBarProduct (frontend/src/types/pipeline.ts).

export interface BriefingCourtItem {
  name: string
  type: string
  pricePerSlot: number
  slotMinutes: number
  capacity?: number | null
}

export interface BriefingBusinessHourItem {
  dayOfWeek: number
  openTime: string
  closeTime: string
  active: boolean
  bufferMinutes: number
}

export type BriefingPaymentMethod = 'CASH' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'PIX' | 'TRANSFER'

export interface BriefingPaymentFeeItem {
  method: BriefingPaymentMethod
  feePercent: number
}

export interface BriefingBarProductItem {
  name: string
  price: number
  costPrice: number
  category?: string
}

export interface BriefingUserItem {
  name: string
  email: string
  role: 'ADMIN' | 'OPERATOR'
}

export interface BriefingTimePeriodItem {
  label?: string
  weekdays?: number[]
  startTime: string
  endTime: string
  premium?: boolean
  price?: number | null
  promoPrice?: number | null
  promoLabel?: string | null
}

export interface BriefingCouponItem {
  code: string
  description?: string
  discountPercent: number
  minAmount?: number | null
  maxDiscount?: number | null
  expiresAt?: string | null
  maxUses?: number | null
}

export interface BriefingBusinessInfo {
  arenaName: string
  ownerName: string
  legalName: string
  contactName: string
  email: string
  phone: string
  phone2?: string
  document: string
  address?: string
}

// Resposta de um único campo: texto, número, boolean, string[] (multiselect),
// um dos arrays estruturados de TECNICO, ou o objeto único de CADASTRO.
export type BriefingAnswerValue =
  | string
  | number
  | boolean
  | string[]
  | BriefingCourtItem[]
  | BriefingBusinessHourItem[]
  | BriefingPaymentFeeItem[]
  | BriefingBarProductItem[]
  | BriefingUserItem[]
  | BriefingTimePeriodItem[]
  | BriefingCouponItem[]
  | BriefingBusinessInfo

// { [fieldId]: valor } — mesmo shape que o backend espera no POST.
export type BriefingAnswers = Record<string, BriefingAnswerValue>
