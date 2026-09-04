// Cria (ou atualiza, se já existir) os dois templates de briefing padrão da
// MK — Cadastro e Ficha técnica — e a mensagem padrão de convite de entrega.
// Idempotente: pode rodar de novo a qualquer momento pra aplicar mudanças de
// conteúdo (é a "fonte da verdade" desses templates — não são editados pela
// UI de construtor do superadmin).
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const CADASTRO_TEMPLATE_NAME = 'Cadastro padrão MK'
const TECNICO_TEMPLATE_NAME = 'Ficha técnica padrão MK'

interface FieldSpec {
  label: string
  helpText?: string
  fieldType: string
  required: boolean
}

async function upsertStandardTemplate(type: 'CADASTRO' | 'TECNICO', name: string, fields: FieldSpec[]) {
  const existing = await prisma.briefingTemplate.findFirst({ where: { type, name } })
  const templateId = existing
    ? existing.id
    : (await prisma.briefingTemplate.create({ data: { type, name, active: false } })).id

  await prisma.$transaction([
    prisma.briefingField.deleteMany({ where: { templateId } }),
    ...fields.map((f, position) =>
      prisma.briefingField.create({
        data: {
          templateId,
          position,
          label: f.label,
          helpText: f.helpText ?? null,
          fieldType: f.fieldType,
          required: f.required,
        },
      }),
    ),
    // Garante "só um ativo por type" — mesma regra do briefing.service.ts.
    prisma.briefingTemplate.updateMany({ where: { type, active: true, NOT: { id: templateId } }, data: { active: false } }),
    prisma.briefingTemplate.update({ where: { id: templateId }, data: { active: true } }),
  ])

  console.log(`✅ Template "${name}" (${type}) pronto — ${fields.length} campo(s).`)
  return templateId
}

async function main() {
  await upsertStandardTemplate('CADASTRO', CADASTRO_TEMPLATE_NAME, [
    {
      label: 'Dados da arena',
      helpText: 'Esses dados vão para o contrato e para o cadastro da sua arena no sistema.',
      fieldType: 'BUSINESS_INFO',
      required: true,
    },
  ])

  await upsertStandardTemplate('TECNICO', TECNICO_TEMPLATE_NAME, [
    {
      label: 'Quadras',
      helpText: 'Cadastre cada quadra com nome, tipo, preço e duração do horário.',
      fieldType: 'COURTS_LIST',
      required: true,
    },
    {
      label: 'Horário de funcionamento',
      helpText: 'Defina o horário de abertura e fechamento em cada dia da semana.',
      fieldType: 'BUSINESS_HOURS',
      required: true,
    },
    {
      label: 'Faixas de horário / horário nobre',
      helpText: 'Opcional — crie faixas com preço diferenciado (ex.: horário nobre).',
      fieldType: 'TIME_PERIODS',
      required: false,
    },
    {
      label: 'Taxas por forma de pagamento',
      helpText: 'Opcional — informe se cobra uma taxa adicional por cartão, etc.',
      fieldType: 'PAYMENT_FEES',
      required: false,
    },
    {
      label: 'Categorias do bar',
      helpText: 'Opcional — ex.: Bebidas, Lanches, Petiscos.',
      fieldType: 'BAR_CATEGORIES',
      required: false,
    },
    {
      label: 'Produtos do bar',
      helpText: 'Opcional — cadastre os produtos vendidos no bar da arena.',
      fieldType: 'BAR_PRODUCTS',
      required: false,
    },
    {
      label: 'Cupons de desconto',
      helpText: 'Opcional — cupons que já quer deixar ativos no lançamento.',
      fieldType: 'COUPONS',
      required: false,
    },
    {
      label: 'Usuários adicionais',
      helpText: 'Opcional — outras pessoas da sua equipe que vão acessar o sistema (a senha de cada um é gerada e repassada pela equipe MK).',
      fieldType: 'USERS',
      required: false,
    },
    {
      label: 'Link público desejado',
      helpText: 'Endereço do link de agendamento da sua arena (ex.: arena-do-ze). Só letras minúsculas, números e hífen.',
      fieldType: 'PUBLIC_SLUG',
      required: true,
    },
  ])

  await prisma.commercialMessageTemplate.upsert({
    where: { key: 'DELIVERY_INVITE' },
    create: {
      key: 'DELIVERY_INVITE',
      label: 'Convite de entrega',
      body: 'Oi {dono}! Tudo certo pra entrega da {arena} no dia {data} às {hora}. Vamos fazer isso por vídeo: {meetLink}',
    },
    update: {},
  })
  console.log('✅ Mensagem padrão de convite de entrega pronta.')

  console.log('🌱 Seed de briefing padrão concluído.')
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
