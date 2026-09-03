import { prisma } from '../config/database'
import { asaasRequest, getSubaccountApiKey } from './asaas.service'

// Cobrança de mensalista via Asaas — roda sempre na SUBCONTA da arena (o
// dinheiro cai direto pro dono, não pra MK). Pré-requisito: a arena já ter
// subconta ativa (ver asaas.service.ts createSubaccount) — sem isso,
// `getSubaccountApiKey` devolve null e as funções abaixo lançam erro.
// Docs: https://docs.asaas.com/reference/criar-nova-cobranca

export type AsaasBillingType = 'BOLETO' | 'PIX' | 'CREDIT_CARD'

interface AsaasCustomer {
  id: string
}

interface AsaasPayment {
  id: string
  invoiceUrl: string
  bankSlipUrl?: string | null
  status: string
}

async function requireSubaccountKey(tenantId: string): Promise<string> {
  const key = await getSubaccountApiKey(tenantId)
  if (!key) {
    throw Object.assign(
      new Error('Esta arena ainda não tem conta de pagamento (Asaas) ativa'),
      { statusCode: 400 },
    )
  }
  return key
}

// Cria (ou reaproveita, se `Rental.asaasCustomerId` já existir) o cliente no
// Asaas — pré-requisito pra criar qualquer cobrança. `cpfCnpj` é opcional: o
// Asaas aceita cliente sem documento pra boleto/pix simples, mas cartão pode
// exigir depois — deixamos undefined se o mensalista não informou.
export async function getOrCreateAsaasCustomer(
  tenantId: string,
  rental: { id: string; asaasCustomerId: string | null; clientName: string; clientPhone: string | null },
  extra?: { email?: string; cpfCnpj?: string },
): Promise<string> {
  if (rental.asaasCustomerId) return rental.asaasCustomerId

  const apiKeyOverride = await requireSubaccountKey(tenantId)
  const customer = await asaasRequest<AsaasCustomer>('/customers', {
    method: 'POST',
    apiKeyOverride,
    body: {
      name: rental.clientName,
      mobilePhone: rental.clientPhone?.replace(/\D/g, '') || undefined,
      email: extra?.email,
      cpfCnpj: extra?.cpfCnpj?.replace(/\D/g, ''),
      externalReference: rental.id,
    },
  })

  await prisma.rental.update({ where: { id: rental.id }, data: { asaasCustomerId: customer.id } })
  return customer.id
}

// Cria a cobrança de uma parcela mensal (`RentalPayment`) e grava
// `asaasPaymentId`/`invoiceUrl`/`billingType` na própria linha. `dueDate` no
// formato YYYY-MM-DD (Asaas espera data pura, sem hora).
export async function createRentalCharge(
  tenantId: string,
  rentalPaymentId: string,
  billingType: AsaasBillingType,
): Promise<{ invoiceUrl: string; asaasPaymentId: string }> {
  const rentalPayment = await prisma.rentalPayment.findUnique({
    where: { id: rentalPaymentId },
    include: { rental: true },
  })
  if (!rentalPayment) throw Object.assign(new Error('Cobrança não encontrada'), { statusCode: 404 })

  const apiKeyOverride = await requireSubaccountKey(tenantId)
  const customerId = await getOrCreateAsaasCustomer(tenantId, rentalPayment.rental, {
    email: rentalPayment.rental.email ?? undefined,
    cpfCnpj: rentalPayment.rental.cpfCnpj ?? undefined,
  })

  const dueDate = rentalPayment.dueDate.toISOString().slice(0, 10)
  const payment = await asaasRequest<AsaasPayment>('/payments', {
    method: 'POST',
    apiKeyOverride,
    body: {
      customer: customerId,
      billingType,
      value: Number(rentalPayment.amount),
      dueDate,
      description: `Mensalidade — ${rentalPayment.rental.clientName}`,
      externalReference: rentalPayment.id,
    },
  })

  await prisma.rentalPayment.update({
    where: { id: rentalPaymentId },
    data: {
      billingType,
      asaasPaymentId: payment.id,
      invoiceUrl: payment.invoiceUrl,
    },
  })

  return { invoiceUrl: payment.invoiceUrl, asaasPaymentId: payment.id }
}

// Eventos que confirmam pagamento — Asaas manda vários status ao longo do
// ciclo de vida da cobrança; só esses dois significam "dinheiro confirmado".
const PAID_EVENTS = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'])

// Processa um evento de webhook do Asaas — idempotente (reprocessar o mesmo
// evento não duplica efeito, só reescreve o mesmo status/paidAt).
export async function handleAsaasWebhookEvent(body: { event?: string; payment?: { id?: string; status?: string } }): Promise<void> {
  const asaasPaymentId = body.payment?.id
  if (!asaasPaymentId) return

  const rentalPayment = await prisma.rentalPayment.findFirst({ where: { asaasPaymentId } })
  if (!rentalPayment) return // cobrança de outro fluxo (ou id desconhecido) — ignora

  if (body.event && PAID_EVENTS.has(body.event)) {
    await prisma.rentalPayment.update({
      where: { id: rentalPayment.id },
      data: { status: 'PAID', paidAt: new Date() },
    })
  }
}
