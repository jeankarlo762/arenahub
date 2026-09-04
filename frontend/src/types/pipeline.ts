export type PipelineStage =
  | 'CADASTRO'
  | 'CONTRATO'
  | 'FICHA_TECNICA'
  | 'CONFIGURACAO'
  | 'VALIDACAO'
  | 'PRONTO_ENTREGA'
  | 'ENTREGA_RECENTE'

export const PIPELINE_STAGES: PipelineStage[] = [
  'CADASTRO', 'CONTRATO', 'FICHA_TECNICA', 'CONFIGURACAO', 'VALIDACAO', 'PRONTO_ENTREGA', 'ENTREGA_RECENTE',
]

export const STAGE_LABELS: Record<PipelineStage, string> = {
  CADASTRO: 'Cadastro',
  CONTRATO: 'Contrato',
  FICHA_TECNICA: 'Ficha técnica',
  CONFIGURACAO: 'Configuração',
  VALIDACAO: 'Validação',
  PRONTO_ENTREGA: 'Pronto para entrega',
  ENTREGA_RECENTE: 'Entregas recentes',
}

export interface PipelineLead {
  id: string
  stage: PipelineStage
  archived: boolean
  arenaName: string
  contactName: string
  ownerName: string | null
  legalName: string | null
  email: string
  phone: string
  phone2: string | null
  document: string | null
  address: string | null
  mrrValue: number | string
  setupFee: number | string
  notes: string | null
  contractId: string | null
  contract: { id: string; status: string; signUrl: string | null } | null
  tenantId: string | null
  tenant: { id: string; name: string; active: boolean } | null
  briefingToken: string | null
  briefingResponses: { type: string }[]
  technicalBriefingSentAt: string | null
  validatedAt: string | null
  deliveryMeetLink: string | null
  scheduledDeliveryAt: string | null
  deliveredAt: string | null
  followUp3At: string | null
  followUp7At: string | null
  followUp10At: string | null
  followUp15At: string | null
  createdBy: string | null
  createdAt: string
  updatedAt: string
  stageChangedAt: string
}

export interface StageConfig {
  stageKey: string
  label: string
  color: string
  isCustom: boolean
  position: number
}

export interface CreateLeadInput {
  arenaName: string
  contactName: string
  email: string
  phone: string
  document?: string
  address?: string
  mrrValue: number
  setupFee: number
  notes?: string
}

export type UpdateLeadInput = Partial<CreateLeadInput>

export interface ImportPreviewRow {
  firstName: string
  lastName: string
  phone?: string
  warnings: string[]
}

export interface ProvisionCourtInput {
  name: string
  type: string
  description?: string
  capacity?: number | null
  pricePerSlot: number
  slotMinutes: number
  imageUrl?: string
}

export interface ProvisionBusinessHour {
  dayOfWeek: number
  openTime: string
  closeTime: string
  active: boolean
}

export interface ProvisionFee {
  method: 'CASH' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'PIX' | 'TRANSFER'
  feePercent: number
}

export interface ProvisionBarProduct {
  name: string
  description?: string
  price: number
  costPrice: number
  category?: string
}

export interface ProvisionClient {
  firstName: string
  lastName: string
  phone?: string
}

export interface ProvisionUser {
  name: string
  email: string
  password: string
  role: 'ADMIN' | 'OPERATOR'
}

export interface ProvisionTimePeriod {
  courtId?: string | null
  label?: string | null
  weekdays?: number[]
  startTime: string
  endTime: string
  premium?: boolean
  price?: number | null
  promoPrice?: number | null
  promoLabel?: string | null
  active?: boolean
}

export interface ProvisionCoupon {
  code: string
  description?: string | null
  discountPercent: number
  minAmount?: number | null
  maxDiscount?: number | null
  expiresAt?: string | null
  maxUses?: number | null
  active?: boolean
}

export interface ProvisionInput {
  adminName: string
  adminEmail: string
  adminPassword: string
  courts: ProvisionCourtInput[]
  businessHours: ProvisionBusinessHour[]
  paymentFees: ProvisionFee[]
  barCategories: string[]
  barProducts: ProvisionBarProduct[]
  clients: ProvisionClient[]
  additionalUsers: ProvisionUser[]
  timePeriods: ProvisionTimePeriod[]
  coupons: ProvisionCoupon[]
}
