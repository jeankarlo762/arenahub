// Converte telefone -> link do WhatsApp, usado pelas seções da landing page.
export function whatsappLink(raw: string): string {
  const digits = raw.split('/')[0].replace(/\D/g, '')
  // DDD + número (10 ou 11 dígitos) ganha o 55 do Brasil; com 12+ dígitos o 55 já veio junto.
  return `https://wa.me/${digits.length <= 11 ? `55${digits}` : digits}`
}
