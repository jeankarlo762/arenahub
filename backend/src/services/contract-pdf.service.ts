import crypto from 'node:crypto'
import PDFDocument from 'pdfkit'
import { env } from '../config/env'
import { formatDateBR } from '../utils/date'
import { isValidCNPJ } from '../utils/br-document'

// Dados da CONTRATADA (qualificação obrigatória das partes). Configurados por
// variáveis de ambiente CONTRATADA_* — nunca deixe o CNPJ fictício em produção.
export function getContratada() {
  return {
    name: env.CONTRATADA_NAME,
    document: env.CONTRATADA_CNPJ?.trim() || null,
    address: env.CONTRATADA_ADDRESS,
    representative: env.CONTRATADA_REPRESENTATIVE?.trim() || null,
    email: env.CONTRATADA_EMAIL?.trim() || null,
    foro: env.CONTRATADA_FORO,
  }
}

export function isContratadaConfigured(): boolean {
  const c = getContratada()
  return !!c.document && isValidCNPJ(c.document)
}

const BRAND = '#B80000'

// CC art. 598: a prestação de serviço não pode ser contratada por mais de 4 anos.
export const MAX_DURATION_MONTHS = 48

export interface ContractPdfInput {
  id: string
  title: string
  clientName: string
  clientDocument?: string | null
  clientEmail?: string | null
  clientAddress?: string | null
  serviceObject?: string | null
  monthlyValue: number
  paymentDay?: number | null
  startDate?: Date | null
  durationMonths?: number | null
  bodyText?: string | null
}

function money(v: number): string {
  return `R$ ${v.toFixed(2).replace('.', ',')}`
}

function fmtDate(d?: Date | null): string {
  if (!d) return '____/____/________'
  return formatDateBR(d)
}

const UNIDADES = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']

function ate999(n: number): string {
  if (n === 0) return ''
  if (n === 100) return 'cem'
  const c = Math.floor(n / 100)
  const r = n % 100
  const parts: string[] = []
  if (c) parts.push(CENTENAS[c])
  if (r) {
    if (r < 20) parts.push(UNIDADES[r])
    else parts.push(DEZENAS[Math.floor(r / 10)] + (r % 10 ? ` e ${UNIDADES[r % 10]}` : ''))
  }
  return parts.join(' e ')
}

function inteiroPorExtenso(n: number): string {
  if (n === 0) return 'zero'
  const mil = Math.floor(n / 1000)
  const resto = n % 1000
  const parts: string[] = []
  if (mil) parts.push(mil === 1 ? 'mil' : `${ate999(mil)} mil`)
  if (resto) parts.push(ate999(resto))
  return parts.join(resto < 100 || resto % 100 === 0 ? ' e ' : ' ')
}

// Valor monetário por extenso (CC art. 104 — objeto determinado; evita
// divergência entre algarismos e texto).
export function moneyExtenso(v: number): string {
  const cents = Math.round(v * 100)
  const reais = Math.floor(cents / 100)
  const cent = cents % 100
  const partes: string[] = []
  if (reais) partes.push(`${inteiroPorExtenso(reais)} ${reais === 1 ? 'real' : 'reais'}`)
  if (cent) partes.push(`${inteiroPorExtenso(cent)} ${cent === 1 ? 'centavo' : 'centavos'}`)
  return partes.length ? partes.join(' e ') : 'zero real'
}

// Código de integridade (SHA-256) dos termos — impresso no rodapé para
// conferência do conteúdo do documento assinado (Lei 14.063/2020, art. 4º).
export function contractIntegrityCode(input: ContractPdfInput, body: string): string {
  const canonical = JSON.stringify([
    input.id, input.title, input.clientName, input.clientDocument ?? '', input.clientAddress ?? '',
    input.monthlyValue, input.paymentDay ?? null, input.durationMonths ?? null,
    input.startDate ? input.startDate.toISOString() : null, body,
  ])
  return crypto.createHash('sha256').update(canonical).digest('hex').toUpperCase()
}

// Cláusulas padrão — usadas quando o contrato não tem um corpo personalizado.
// Contrato empresarial (B2B) de licenciamento/prestação de serviços SaaS, no
// limite do que a lei brasileira permite a favor da CONTRATADA, respeitando os
// pisos de ordem pública (CC arts. 412, 413, 422, 424, 598, 944; Lei 10.192/01
// art. 2º; LGPD). Recomenda-se revisão por advogado inscrito na OAB antes do uso.
export function defaultContractBody(input: ContractPdfInput): string {
  const contratada = getContratada()
  const valor = money(input.monthlyValue)
  const valorExt = moneyExtenso(input.monthlyValue)
  const meses = Math.min(input.durationMonths || 12, MAX_DURATION_MONTHS)
  const vigencia = `${meses} (${inteiroPorExtenso(meses)}) meses`
  const venc = input.paymentDay ? `todo dia ${input.paymentDay} de cada mês` : 'em data mensal ajustada entre as partes'
  const objeto = input.serviceObject
    || 'a concessão de licença de uso, não exclusiva e intransferível, da plataforma ArenaHub (software como serviço — SaaS) para gestão de quadras esportivas, incluindo agendamentos, mensalistas, financeiro e link público de reservas, bem como o suporte técnico correspondente'
  const foro = contratada.foro

  return [
    `CLÁUSULA 1ª — DAS DEFINIÇÕES. Para os fins deste contrato: (a) PLATAFORMA é o software ArenaHub e suas atualizações, hospedado pela CONTRATADA; (b) DADOS DA CONTRATANTE são as informações inseridas por ela ou por seus usuários e clientes na PLATAFORMA; (c) USUÁRIOS são as pessoas autorizadas pela CONTRATANTE a acessar a PLATAFORMA; (d) SERVIÇOS são o licenciamento, a hospedagem, a manutenção e o suporte descritos neste instrumento.`,
    `CLÁUSULA 2ª — DO OBJETO. O presente contrato tem por objeto ${objeto.replace(/\.$/, '')}. A licença é concedida por prazo determinado, de forma não exclusiva, intransferível e não sublicenciável, nos termos da Lei nº 9.609/1998. Não há transferência de código-fonte, de propriedade intelectual ou de qualquer direito sobre a PLATAFORMA, que pertencem exclusivamente à CONTRATADA (Leis nº 9.609/1998 e nº 9.610/1998).`,
    `CLÁUSULA 3ª — DA NATUREZA EMPRESARIAL DA RELAÇÃO. A CONTRATANTE declara que contrata os SERVIÇOS como insumo de sua atividade econômica e que o presente contrato é celebrado entre partes plenamente capazes, em condições de livre negociação, aplicando-se o princípio da intervenção mínima e da excepcionalidade da revisão contratual (Código Civil, arts. 421 e 421-A, incluídos pela Lei nº 13.874/2019), sem prejuízo das normas de ordem pública.`,
    `CLÁUSULA 4ª — DO VALOR E DO PAGAMENTO. Pela licença e pelos SERVIÇOS, a CONTRATANTE pagará à CONTRATADA o valor mensal de ${valor} (${valorExt}), com vencimento ${venc}, por boleto, Pix ou outro meio indicado pela CONTRATADA. §1º — O pagamento será devido ainda que a CONTRATANTE não utilize a PLATAFORMA no período. §2º — Os tributos incidentes sobre a atividade da CONTRATADA estão incluídos no valor; os incidentes sobre a atividade da CONTRATANTE são de sua exclusiva responsabilidade. §3º — A CONTRATADA emitirá o documento fiscal correspondente na forma da legislação.`,
    `CLÁUSULA 5ª — DO REAJUSTE. O valor mensal será reajustado a cada período de 12 (doze) meses, contado da data de início da vigência, pela variação positiva acumulada do IPCA/IBGE (ou, na sua extinção, pelo índice oficial que o substituir), observada a periodicidade mínima anual exigida pela Lei nº 10.192/2001, art. 2º, e pela Lei nº 9.069/1995, art. 28. Poderá ainda ser aplicado reajuste superior, mediante aviso prévio de 60 (sessenta) dias, facultando-se à CONTRATANTE, nesse prazo, rescindir o contrato sem a multa da Cláusula 12ª.`,
    `CLÁUSULA 6ª — DA MORA E DA INADIMPLÊNCIA. O atraso no pagamento sujeitará a CONTRATANTE, de pleno direito e independentemente de notificação, a: (a) multa moratória de 2% (dois por cento) sobre o valor devido; (b) juros de mora de 1% (um por cento) ao mês, calculados pro rata die (Código Civil, arts. 406 e 408; CTN, art. 161, §1º); (c) atualização monetária pelo IPCA/IBGE; e (d) honorários advocatícios de 10% (dez por cento) sobre o débito, em caso de cobrança extrajudicial ou judicial (Código Civil, arts. 389 e 395). §1º — Persistindo a mora por mais de 10 (dez) dias, a CONTRATADA poderá, após comunicação por e-mail, suspender o acesso à PLATAFORMA até a regularização (Código Civil, art. 476), sem que isso configure descumprimento seu nem gere direito a indenização, mantendo-se devidas as mensalidades do período de suspensão. §2º — Persistindo a mora por mais de 30 (trinta) dias, a CONTRATADA poderá rescindir o contrato por justa causa, sem prejuízo da multa da Cláusula 12ª, e levar o débito a protesto e aos cadastros de proteção ao crédito, observada a legislação (Lei nº 9.492/1997).`,
    `CLÁUSULA 7ª — DA VIGÊNCIA E DA RENOVAÇÃO. O contrato vigorará por ${vigencia}, a contar de ${fmtDate(input.startDate)}. Findo o prazo, renovar-se-á automaticamente por períodos sucessivos de 12 (doze) meses, desde que cada período, somado ao anterior, respeite o limite de 4 (quatro) anos por ajuste previsto no art. 598 do Código Civil, devendo as partes formalizar novo termo ao atingi-lo. Qualquer das partes poderá impedir a renovação mediante comunicação escrita com antecedência mínima de 30 (trinta) dias do término do período em curso.`,
    `CLÁUSULA 8ª — DAS OBRIGAÇÕES DA CONTRATADA. A CONTRATADA obriga-se a: (a) manter a PLATAFORMA em funcionamento, com disponibilidade-alvo mensal de 99% (noventa e nove por cento), excluídas manutenções programadas comunicadas com antecedência razoável, falhas de terceiros (provedores de nuvem, internet, meios de pagamento, WhatsApp e demais integrações), caso fortuito e força maior (Código Civil, art. 393); (b) prestar suporte técnico em horário comercial por seus canais oficiais; (c) adotar medidas de segurança técnicas e administrativas razoáveis para proteger os DADOS DA CONTRATANTE; (d) realizar cópias de segurança periódicas. As obrigações da CONTRATADA são de meio, não de resultado.`,
    `CLÁUSULA 9ª — DAS OBRIGAÇÕES DA CONTRATANTE. A CONTRATANTE obriga-se a: (a) pagar pontualmente o valor ajustado; (b) utilizar a PLATAFORMA conforme este contrato, os Termos de Uso e a legislação, respondendo por seus USUÁRIOS; (c) manter sigilo de logins e senhas, respondendo por todo acesso realizado com suas credenciais; (d) manter seus dados cadastrais atualizados; (e) não copiar, descompilar, realizar engenharia reversa, revender, sublicenciar ou ceder a PLATAFORMA, nem utilizá-la para fins ilícitos ou para atividade que viole direitos de terceiros; (f) responder pela licitude, exatidão e legitimidade dos dados inseridos e por obter, perante seus clientes e usuários finais, as autorizações e bases legais necessárias ao tratamento dos dados; (g) responder por suas relações comerciais, tributárias, consumeristas e trabalhistas com seus próprios clientes e empregados, isentando a CONTRATADA de qualquer responsabilidade a esse respeito.`,
    `CLÁUSULA 10ª — DA PROTEÇÃO DE DADOS PESSOAIS (LGPD). As partes comprometem-se a cumprir a Lei nº 13.709/2018 (LGPD). §1º — Quanto aos dados pessoais de clientes e usuários finais da CONTRATANTE inseridos na PLATAFORMA, a CONTRATANTE atua como CONTROLADORA e a CONTRATADA como OPERADORA (LGPD, art. 5º, VI e VII), tratando-os somente para execução dos SERVIÇOS e conforme as instruções lícitas da CONTRATANTE (art. 39). §2º — Quanto aos dados cadastrais da CONTRATANTE e de seus representantes, a CONTRATADA atua como controladora, com base na execução de contrato e no cumprimento de obrigação legal (art. 7º, II e V), e a tratará conforme sua Política de Privacidade. §3º — A CONTRATADA adotará medidas de segurança aptas a proteger os dados contra acessos não autorizados e situações acidentais ou ilícitas (art. 46) e comunicará à CONTRATANTE, em prazo razoável, incidente de segurança que possa acarretar risco ou dano relevante aos titulares (art. 48). §4º — A CONTRATANTE autoriza a contratação de suboperadores (hospedagem, e-mail, mensageria, meios de pagamento e assinatura eletrônica), inclusive com transferência internacional de dados nas hipóteses do art. 33 da LGPD, respondendo a CONTRATADA por eles nos limites da lei. §5º — Compete à CONTRATANTE atender, como controladora, às solicitações dos titulares (art. 18), cabendo à CONTRATADA auxiliá-la dentro das funcionalidades da PLATAFORMA. §6º — Encerrado o contrato, aplica-se a Cláusula 13ª quanto à exportação e eliminação dos dados, ressalvada a conservação exigida por lei (art. 16, I).`,
    `CLÁUSULA 11ª — DA CONFIDENCIALIDADE. Cada parte manterá em sigilo as informações confidenciais da outra a que tiver acesso (incluindo condições comerciais, preços, código, arquitetura e dados de clientes), usando-as apenas para os fins deste contrato, durante a vigência e por 5 (cinco) anos após seu término, sob pena de responder por perdas e danos, sem prejuízo das sanções por concorrência desleal (Lei nº 9.279/1996, art. 195, XI). Excetuam-se informações de domínio público, já conhecidas licitamente ou cuja divulgação seja exigida por lei ou ordem judicial.`,
    `CLÁUSULA 12ª — DA RESCISÃO E DA MULTA. O contrato poderá ser rescindido: (a) por qualquer das partes, sem justa causa, mediante aviso prévio escrito de 30 (trinta) dias, permanecendo devidas as mensalidades até o término do aviso; (b) por qualquer das partes, por justa causa, em caso de descumprimento de obrigação não sanado em 10 (dez) dias após notificação, ou de falência, recuperação judicial ou insolvência da outra (Código Civil, art. 475). §1º — Se, antes do término do prazo de vigência inicial ou da renovação em curso, a CONTRATANTE rescindir sem justa causa, ou a CONTRATADA rescindir por justa causa imputável à CONTRATANTE, será devida à CONTRATADA multa compensatória equivalente a 30% (trinta por cento) das mensalidades vincendas até o fim do período, limitada ao valor da obrigação principal (Código Civil, art. 412), sem prejuízo das mensalidades vencidas, e passível de redução equitativa pelo juiz se cumprida em parte ou manifestamente excessiva (art. 413). §2º — Não é devida a multa se a rescisão decorrer de descumprimento grave e não sanado da CONTRATADA.`,
    `CLÁUSULA 13ª — DOS DADOS APÓS O ENCERRAMENTO. Encerrado o contrato por qualquer motivo, a CONTRATANTE poderá solicitar a exportação de seus dados em formato usual, em até 30 (trinta) dias; findo esse prazo, a CONTRATADA poderá eliminar os dados, ressalvados os que deva conservar por obrigação legal ou regulatória (como registros de acesso a aplicações, por 6 meses, nos termos do art. 15 da Lei nº 12.965/2014 — Marco Civil da Internet — e documentos fiscais, pelo prazo prescricional tributário) ou para exercício regular de direitos em processo judicial, administrativo ou arbitral.`,
    `CLÁUSULA 14ª — DA LIMITAÇÃO DE RESPONSABILIDADE. Na máxima extensão permitida em lei, e sem prejuízo da responsabilidade por dolo ou culpa grave, que não pode ser excluída (Código Civil, arts. 392 e 944), a responsabilidade total da CONTRATADA por todos os danos decorrentes deste contrato, contratual ou extracontratual, fica limitada ao valor efetivamente pago pela CONTRATANTE nos 12 (doze) meses anteriores ao evento danoso. A CONTRATADA não responde por lucros cessantes, perda de receita, de oportunidade de negócio ou de reservas, nem por danos indiretos; por indisponibilidade decorrente de falhas de terceiros, caso fortuito ou força maior; por uso indevido da PLATAFORMA ou das credenciais pela CONTRATANTE ou por terceiros a ela vinculados; nem por informações incorretas inseridas pela CONTRATANTE. Esta cláusula expressa a alocação de riscos considerada na formação do preço, livremente negociada entre partes empresariais.`,
    `CLÁUSULA 15ª — DA PROPRIEDADE INTELECTUAL E DOS DADOS. Os DADOS DA CONTRATANTE permanecem de sua titularidade. A CONTRATADA poderá utilizar dados agregados e anonimizados, sem possibilidade de identificação de pessoas ou da CONTRATANTE, para estatísticas, melhoria e segurança da PLATAFORMA (LGPD, art. 12). Sugestões de melhoria enviadas pela CONTRATANTE poderão ser livremente incorporadas pela CONTRATADA, sem ônus.`,
    `CLÁUSULA 16ª — DA CONDUTA ÉTICA E ANTICORRUPÇÃO. As partes declaram cumprir a Lei nº 12.846/2013 (Lei Anticorrupção) e não praticar atos de corrupção, lavagem de dinheiro ou fraude, nem utilizar mão de obra em condição ilegal, podendo a parte inocente rescindir o contrato de imediato, por justa causa, em caso de violação.`,
    `CLÁUSULA 17ª — DAS DISPOSIÇÕES GERAIS. (a) Este contrato não cria vínculo societário, de representação, de associação, de franquia ou de emprego entre as partes ou seus prepostos. (b) A CONTRATADA poderá ceder o contrato ou subcontratar parte dos SERVIÇOS; a CONTRATANTE somente com autorização prévia e escrita da CONTRATADA. (c) A tolerância de uma parte quanto ao descumprimento da outra não constitui novação nem renúncia. (d) A nulidade ou ineficácia de qualquer cláusula não afetará as demais, que permanecerão em vigor (Código Civil, art. 184). (e) Alterações somente serão válidas se formalizadas por escrito, inclusive eletronicamente, pelas partes, ressalvados os reajustes previstos neste contrato e atualizações dos Termos de Uso que não reduzam direitos da CONTRATANTE. (f) As comunicações entre as partes poderão ser feitas por e-mail ou pela própria PLATAFORMA, para os endereços informados neste contrato, considerando-se recebidas no dia do envio. (g) Este contrato substitui entendimentos anteriores sobre o mesmo objeto. (h) A CONTRATANTE autoriza a CONTRATADA a citá-la como cliente em materiais comerciais, podendo revogar a autorização por aviso escrito. (i) As partes interpretarão este contrato segundo a boa-fé objetiva e a probidade (Código Civil, art. 422).`,
    `CLÁUSULA 18ª — DA ASSINATURA ELETRÔNICA. As partes reconhecem como válida, autêntica e vinculante a assinatura deste instrumento por meio eletrônico, ainda que fora do padrão ICP-Brasil, nos termos do art. 10, §2º, da Medida Provisória nº 2.200-2/2001, do art. 4º da Lei nº 14.063/2020 e do art. 107 do Código Civil, dispensando-se a via física. Os registros de assinatura (data, hora, endereço IP e dados de autenticação) constituem prova da manifestação de vontade. O instrumento assim assinado constitui título executivo extrajudicial (Código de Processo Civil, art. 784, III e §4º), dispensada a assinatura de testemunhas quando sua integridade for conferida por provedor de assinatura eletrônica. As partes declaram que o signatário possui poderes para obrigá-las.`,
    `CLÁUSULA 19ª — DA SOLUÇÃO DE CONTROVÉRSIAS E DO FORO. As partes tentarão resolver amigavelmente qualquer controvérsia em 15 (quinze) dias da notificação, podendo recorrer à mediação (Lei nº 13.140/2015), sem prejuízo de medidas urgentes e da cobrança de valores líquidos. Fica eleito o foro da ${foro} para dirimir quaisquer questões oriundas deste contrato, com renúncia a qualquer outro, por mais privilegiado que seja (Código de Processo Civil, art. 63).`,
  ].join('\n\n')
}

// Gera o PDF do contrato e retorna um Buffer.
export function generateContractPdf(input: ContractPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const contratada = getContratada()
      const body = input.bodyText && input.bodyText.trim() ? input.bodyText : defaultContractBody(input)
      const integrity = contractIntegrityCode(input, body)

      const doc = new PDFDocument({
        size: 'A4',
        margin: 56,
        bufferPages: true,
        info: { Title: input.title, Author: contratada.name, Subject: `Contrato nº ${input.id.slice(-8).toUpperCase()}` },
      })
      const chunks: Buffer[] = []
      doc.on('data', (c: Buffer) => chunks.push(c))
      doc.on('end', () => resolve(Buffer.concat(chunks)))
      doc.on('error', reject)

      // Cabeçalho
      doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(16).text(input.title.toUpperCase(), { align: 'center' })
      doc.moveDown(0.3)
      doc.fillColor('#666').font('Helvetica').fontSize(9)
        .text(`Contrato nº ${input.id.slice(-8).toUpperCase()}`, { align: 'center' })
      doc.moveDown(1.2)

      // Qualificação das partes
      doc.fillColor('#111').font('Helvetica-Bold').fontSize(11).text('CONTRATADA')
      doc.font('Helvetica').fontSize(10).fillColor('#222')
        .text(`${contratada.name}, inscrita no CNPJ sob o nº ${contratada.document ?? '__.___.___/____-__'}, com sede em ${contratada.address}.`, { align: 'justify' })
      if (contratada.representative) doc.text(`Representante legal: ${contratada.representative}`)
      if (contratada.email) doc.text(`E-mail para comunicações: ${contratada.email}`)
      doc.moveDown(0.6)

      doc.font('Helvetica-Bold').fontSize(11).fillColor('#111').text('CONTRATANTE')
      doc.font('Helvetica').fontSize(10).fillColor('#222')
        .text(`${input.clientName}, inscrito(a) no CPF/CNPJ sob o nº ${input.clientDocument || '_______________'}.`, { align: 'justify' })
      doc.text(`Endereço: ${input.clientAddress || '_______________________________'}`)
      doc.text(`E-mail para comunicações: ${input.clientEmail || '_______________'}`)
      doc.moveDown(0.8)
      doc.text('As partes acima qualificadas, de comum acordo, firmam o presente contrato, regido pelas cláusulas a seguir e pela legislação brasileira.', { align: 'justify' })
      doc.moveDown(1)

      // Corpo / cláusulas
      doc.font('Helvetica').fontSize(10).fillColor('#111')
      for (const paragraph of body.split(/\n\n+/)) {
        doc.text(paragraph.trim(), { align: 'justify' })
        doc.moveDown(0.6)
      }

      // Assinaturas (blocos nunca quebram entre páginas)
      if (doc.y > doc.page.height - 280) doc.addPage()
      doc.moveDown(1)
      doc.fontSize(10).fillColor('#111')
        .text('E, por estarem justas e contratadas, as partes assinam este instrumento eletronicamente, em 1 (uma) via digital.', { align: 'justify' })
      doc.moveDown(0.8)
      doc.text(`Local e data: ____________________, ${fmtDate(input.startDate) === '____/____/________' ? '____/____/________' : fmtDate(input.startDate)}`)
      doc.moveDown(2.5)
      const y = doc.y
      doc.moveTo(70, y).lineTo(270, y).stroke('#999')
      doc.moveTo(325, y).lineTo(525, y).stroke('#999')
      doc.fontSize(9).fillColor('#444')
        .text('CONTRATADA', 70, y + 4, { width: 200, align: 'center' })
        .text(contratada.name, 70, y + 16, { width: 200, align: 'center' })
        .text('CONTRATANTE', 325, y + 4, { width: 200, align: 'center' })
        .text(input.clientName, 325, y + 16, { width: 200, align: 'center' })

      // Testemunhas (opcionais na assinatura eletrônica; úteis em caso de assinatura física)
      const y2 = y + 70
      doc.moveTo(70, y2).lineTo(270, y2).stroke('#999')
      doc.moveTo(325, y2).lineTo(525, y2).stroke('#999')
      doc.fontSize(9).fillColor('#444')
        .text('Testemunha 1 — Nome / CPF', 70, y2 + 4, { width: 200, align: 'center' })
        .text('Testemunha 2 — Nome / CPF', 325, y2 + 4, { width: 200, align: 'center' })

      // Rodapé em todas as páginas: integridade + paginação
      const range = doc.bufferedPageRange()
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i)
        const bottom = doc.page.height - 40
        doc.page.margins.bottom = 0
        doc.fontSize(6.5).fillColor('#888').font('Helvetica')
          .text(`Integridade SHA-256: ${integrity}`, 56, bottom - 10, { width: doc.page.width - 112, align: 'center', lineBreak: false })
          .text(`Contrato nº ${input.id.slice(-8).toUpperCase()} — Página ${i + 1} de ${range.count}`, 56, bottom, { width: doc.page.width - 112, align: 'center', lineBreak: false })
      }

      doc.end()
    } catch (err) {
      reject(err)
    }
  })
}
