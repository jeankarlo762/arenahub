import { z } from 'zod'

// Extensões que o navegador pode interpretar como documento/script ao serem
// abertas via data: URI (ex: um agente de suporte abrindo o anexo em nova
// aba) — bloqueadas para não permitir upload de um anexo que executa script.
const DANGEROUS_ATTACHMENT_EXTENSIONS = new Set([
  'svg', 'svgz', 'html', 'htm', 'xhtml', 'xml', 'js', 'mjs',
])

const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024 // 2MB
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/

// Anexa validação de attachmentBase64/attachmentName a um schema de objeto:
// os dois campos devem vir juntos, a extensão não pode estar na lista de
// risco, o conteúdo precisa ser base64 válido e caber no limite de tamanho.
type AttachmentFields = { attachmentBase64?: string | null; attachmentName?: string | null }

export function withAttachment<T extends z.ZodRawShape>(shape: T) {
  return z
    .object({
      ...shape,
      attachmentBase64: z.string().optional().nullable(),
      attachmentName: z.string().max(200).optional().nullable(),
    })
    .superRefine((raw, ctx) => {
      const data = raw as AttachmentFields
      if (!data.attachmentBase64 && !data.attachmentName) return

      if (!data.attachmentName) {
        ctx.addIssue({ code: 'custom', path: ['attachmentName'], message: 'Nome do anexo obrigatório' })
        return
      }
      const ext = data.attachmentName.split('.').pop()?.toLowerCase() ?? ''
      if (DANGEROUS_ATTACHMENT_EXTENSIONS.has(ext)) {
        ctx.addIssue({ code: 'custom', path: ['attachmentName'], message: 'Tipo de arquivo não permitido' })
      }

      if (!data.attachmentBase64) {
        ctx.addIssue({ code: 'custom', path: ['attachmentBase64'], message: 'Conteúdo do anexo obrigatório' })
        return
      }
      if (!BASE64_RE.test(data.attachmentBase64)) {
        ctx.addIssue({ code: 'custom', path: ['attachmentBase64'], message: 'Anexo inválido (base64 malformado)' })
        return
      }
      const approxBytes = (data.attachmentBase64.length * 3) / 4
      if (approxBytes > MAX_ATTACHMENT_BYTES) {
        ctx.addIssue({ code: 'custom', path: ['attachmentBase64'], message: 'Anexo maior que 2MB' })
      }
    })
}

export const sendTicketMessageSchema = withAttachment({
  body: z.string().min(1, 'Mensagem obrigatória').max(5000),
})

export type SendTicketMessageInput = z.infer<typeof sendTicketMessageSchema>
