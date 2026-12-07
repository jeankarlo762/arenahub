import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TENANT_ISOLATION_EXCEPTIONS, TENANT_MODELS, UNIT_MODELS } from './tenant-models'

// Lê o schema e lista as tabelas que têm o campo `tenantId` (e `unitId`).
function modelsWithField(field: string): string[] {
  const schema = readFileSync(join(__dirname, '../../../prisma/schema.prisma'), 'utf8')
  const models: string[] = []
  for (const match of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    if (new RegExp(`^\\s+${field}\\s`, 'm').test(match[2])) models.push(match[1])
  }
  return models
}

describe('isolamento entre arenas', () => {
  it('toda tabela com tenantId tem filtro automático ou um motivo registrado para não ter', () => {
    const semDecisao = modelsWithField('tenantId').filter(
      (m) => !TENANT_MODELS.has(m) && !(m in TENANT_ISOLATION_EXCEPTIONS),
    )
    // Tabela nova com tenantId: adicione em TENANT_MODELS (o normal) ou, com motivo, em
    // TENANT_ISOLATION_EXCEPTIONS (shared/config/tenant-models.ts).
    expect(semDecisao).toEqual([])
  })

  it('não há nomes na lista que não existem mais no schema', () => {
    const comTenant = new Set(modelsWithField('tenantId'))
    const sobrando = [...TENANT_MODELS, ...Object.keys(TENANT_ISOLATION_EXCEPTIONS)].filter((m) => !comTenant.has(m))
    expect(sobrando).toEqual([])
  })

  it('nenhuma tabela está ao mesmo tempo filtrada e na lista de exceções', () => {
    expect([...TENANT_MODELS].filter((m) => m in TENANT_ISOLATION_EXCEPTIONS)).toEqual([])
  })

  it('toda tabela filtrada por unidade também é filtrada por arena e tem unitId', () => {
    const comUnidade = new Set(modelsWithField('unitId'))
    expect([...UNIT_MODELS].filter((m) => !TENANT_MODELS.has(m) || !comUnidade.has(m))).toEqual([])
  })
})
