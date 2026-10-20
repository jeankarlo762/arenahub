// Converte telefone -> link do WhatsApp, usado pelas seções da landing page.
export function whatsappLink(raw: string): string {
  const digits = raw.split('/')[0].replace(/\D/g, '')
  return `https://wa.me/${digits.startsWith('55') ? digits : `55${digits}`}`
}
