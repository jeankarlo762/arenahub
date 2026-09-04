// Migração única: renomeia os estágios antigos do Pipeline pros novos 7
// estágios do kanban (Cadastro -> Contrato -> Ficha técnica -> Configuração
// -> Validação -> Pronto para entrega -> Entregas recentes). Rode uma vez
// depois de aplicar o schema novo (`npm run db:push` ou o `start` do deploy)
// e ANTES de considerar o pipeline em produção usando os novos nomes — o
// código já só reconhece os novos valores em PIPELINE_STAGES.
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const STAGE_MAP: Record<string, string> = {
  CADASTRO: 'CADASTRO',
  CONTRATO: 'CONTRATO',
  CONFIGURACAO: 'FICHA_TECNICA',
  PRONTO: 'VALIDACAO',
  ENTREGA: 'PRONTO_ENTREGA',
  ENTREGA_RECENTE: 'ENTREGA_RECENTE',
  ATIVO: 'ENTREGA_RECENTE',
}

async function migrateLeads() {
  for (const [oldStage, newStage] of Object.entries(STAGE_MAP)) {
    if (oldStage === newStage) continue
    const { count } = await prisma.pipelineLead.updateMany({
      where: { stage: oldStage },
      data: { stage: newStage },
    })
    if (count > 0) console.log(`  PipelineLead: ${oldStage} -> ${newStage} (${count} lead(s))`)
  }
}

// Cores customizadas das etapas fixas (PipelineStageConfig, isCustom=false)
// — best-effort, não crítico se algum registro se perder (é só cor).
async function migrateStageColors() {
  for (const [oldStage, newStage] of Object.entries(STAGE_MAP)) {
    if (oldStage === newStage) continue
    const oldConfig = await prisma.pipelineStageConfig.findUnique({ where: { stageKey: oldStage } })
    if (!oldConfig || oldConfig.isCustom) continue
    const newConfig = await prisma.pipelineStageConfig.findUnique({ where: { stageKey: newStage } })
    if (newConfig) {
      await prisma.pipelineStageConfig.delete({ where: { stageKey: oldStage } })
    } else {
      await prisma.pipelineStageConfig.update({
        where: { stageKey: oldStage },
        data: { stageKey: newStage },
      })
    }
    console.log(`  PipelineStageConfig: ${oldStage} -> ${newStage}`)
  }
}

async function main() {
  console.log('🔄 Migrando estágios do Pipeline...')
  await migrateLeads()
  await migrateStageColors()
  console.log('✅ Migração de estágios concluída.')
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
