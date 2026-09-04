import { randomUUID } from 'crypto'
import { prisma } from '../config/database'
import { PIPELINE_STAGES } from '../schemas/pipeline.schema'

export const DEFAULT_STAGE_COLOR = '#ef4444'

const BUILT_IN_LABELS: Record<string, string> = {
  CADASTRO: 'Cadastro',
  CONTRATO: 'Contrato',
  FICHA_TECNICA: 'Ficha técnica',
  CONFIGURACAO: 'Configuração',
  VALIDACAO: 'Validação',
  PRONTO_ENTREGA: 'Pronto para entrega',
  ENTREGA_RECENTE: 'Entregas recentes',
}

export interface StageConfigDto {
  stageKey: string
  label: string
  color: string
  isCustom: boolean
  position: number
}

// Lista as 7 etapas fixas (na ordem fixa do produto) seguidas das
// customizadas (na ordem definida por `position`). Etapas fixas sem
// registro no banco ainda usam a cor padrão.
export async function listStageConfigs(): Promise<StageConfigDto[]> {
  const rows = await prisma.pipelineStageConfig.findMany({ orderBy: { position: 'asc' } })
  const byKey = new Map(rows.map((r) => [r.stageKey, r]))

  const builtIn: StageConfigDto[] = PIPELINE_STAGES.map((key, i) => ({
    stageKey: key,
    label: BUILT_IN_LABELS[key],
    color: byKey.get(key)?.color ?? DEFAULT_STAGE_COLOR,
    isCustom: false,
    position: i,
  }))

  const custom: StageConfigDto[] = rows
    .filter((r) => r.isCustom)
    .map((r) => ({ stageKey: r.stageKey, label: r.label, color: r.color, isCustom: true, position: r.position }))

  return [...builtIn, ...custom]
}

export async function setBuiltInColor(stageKey: string, color: string) {
  if (!(PIPELINE_STAGES as readonly string[]).includes(stageKey)) {
    throw Object.assign(new Error('Etapa fixa inválida'), { statusCode: 400 })
  }
  await prisma.pipelineStageConfig.upsert({
    where: { stageKey },
    create: { stageKey, label: BUILT_IN_LABELS[stageKey], color, isCustom: false },
    update: { color },
  })
  return listStageConfigs()
}

export async function createCustomStage(label: string, color: string) {
  await prisma.$transaction(async (tx) => {
    const last = await tx.pipelineStageConfig.findFirst({
      where: { isCustom: true },
      orderBy: { position: 'desc' },
    })
    await tx.pipelineStageConfig.create({
      data: {
        stageKey: `CUSTOM_${randomUUID()}`,
        label,
        color,
        isCustom: true,
        position: (last?.position ?? -1) + 1,
      },
    })
  })
  return listStageConfigs()
}

export async function deleteCustomStage(stageKey: string) {
  const config = await prisma.pipelineStageConfig.findUnique({ where: { stageKey } })
  if (!config || !config.isCustom) {
    throw Object.assign(new Error('Etapa customizada não encontrada'), { statusCode: 404 })
  }
  await prisma.$transaction(async (tx) => {
    const inUse = await tx.pipelineLead.count({ where: { stage: stageKey } })
    if (inUse > 0) {
      throw Object.assign(
        new Error(`Existem ${inUse} lead(s) nesta etapa — mova-os antes de excluir`),
        { statusCode: 409 },
      )
    }
    await tx.pipelineStageConfig.delete({ where: { stageKey } })
  })
  return listStageConfigs()
}

export async function reorderCustomStages(stageKeys: string[]) {
  const customs = await prisma.pipelineStageConfig.findMany({ where: { isCustom: true } })
  const customKeySet = new Set(customs.map((c) => c.stageKey))
  if (stageKeys.length !== customs.length || !stageKeys.every((k) => customKeySet.has(k))) {
    throw Object.assign(new Error('Lista de etapas customizadas inválida'), { statusCode: 400 })
  }
  await prisma.$transaction(
    stageKeys.map((stageKey, position) =>
      prisma.pipelineStageConfig.update({ where: { stageKey }, data: { position } }),
    ),
  )
  return listStageConfigs()
}

export async function isKnownStage(stageKey: string): Promise<boolean> {
  if ((PIPELINE_STAGES as readonly string[]).includes(stageKey)) return true
  const config = await prisma.pipelineStageConfig.findFirst({ where: { stageKey, isCustom: true } })
  return !!config
}
