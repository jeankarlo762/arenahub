export function parseTime(time: string): { hours: number; minutes: number } {
  const [h, m] = time.split(':').map(Number)
  if (isNaN(h) || isNaN(m)) return { hours: 0, minutes: 0 }
  return { hours: h, minutes: m }
}

export function timeToMinutes(time: string): number {
  const { hours, minutes } = parseTime(time)
  return hours * 60 + minutes
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

// Um horário de FECHAMENTO "00:00" significa meia-noite (fim do dia, 24:00 =
// 1440 min) — não o início do dia. Só faz sentido nesse papel específico
// (fechamento); `timeToMinutes` continua tratando "00:00" como 0 em todo o
// resto (abertura, horário de reserva, etc).
export function closingTimeToMinutes(closeTime: string): number {
  return closeTime === '00:00' ? 1440 : timeToMinutes(closeTime)
}

// `stepMinutes` é o passo entre os horários mostrados (ex.: 30 = a cada meia
// hora); `durationMinutes` é quanto cada reserva efetivamente ocupa (ex.: 60
// = 1h) — por padrão igual ao passo, mantendo o comportamento de grade fixa
// de antes desses dois conceitos serem separados. Um horário só é oferecido
// se a reserva inteira (duração, não só o passo) couber antes do fechamento.
export function generateSlots(
  openTime: string,
  closeTime: string,
  stepMinutes: number,
  durationMinutes: number = stepMinutes,
): string[] {
  const start = timeToMinutes(openTime)
  const end = closingTimeToMinutes(closeTime)
  const slots: string[] = []

  for (let t = start; t + durationMinutes <= end; t += stepMinutes) {
    // Nunca oferece um horário cujo fim caia exatamente na virada do dia
    // (minutesToTime(1440) daria "24:00", que não é um horário real pro
    // cliente selecionar) — só acontece quando o fechamento é meia-noite.
    if (t + durationMinutes === 1440) continue
    slots.push(minutesToTime(t))
  }

  return slots
}

// `bufferMinutes` estende a janela do segundo intervalo pra frente e pra trás
// — usado para impor um intervalo mínimo entre duas reservas consecutivas na
// mesma quadra (Configurações → Estabelecimento).
export function timesOverlap(
  start1: string,
  end1: string,
  start2: string,
  end2: string,
  bufferMinutes = 0,
): boolean {
  const s1 = timeToMinutes(start1)
  const e1 = timeToMinutes(end1)
  const s2 = timeToMinutes(start2)
  const e2 = timeToMinutes(end2)
  return s1 < e2 + bufferMinutes && e1 > s2 - bufferMinutes
}

// Sáb/dom não contam — sem calendário de feriados (nenhum existe no banco
// hoje), então feriado é tratado como dia útil normal.
export function isBusinessDay(date: Date): boolean {
  const day = date.getDay()
  return day !== 0 && day !== 6
}

// Subtrai N dias ÚTEIS de `date` (não conta o próprio `date`, só volta no
// tempo). Usado pro vencimento de mensalista (2 dias úteis antes da
// ocorrência) e pro reenvio de boleto (1 dia útil antes).
export function subtractBusinessDays(date: Date, days: number): Date {
  const result = new Date(date)
  let remaining = days
  while (remaining > 0) {
    result.setDate(result.getDate() - 1)
    if (isBusinessDay(result)) remaining--
  }
  return result
}

// Formata como DD/MM/AAAA no fuso de São Paulo — usar sempre esta função (em
// vez de d.getDate()/getMonth()/getFullYear() direto) pra não depender do
// fuso horário do servidor: dois trechos de código formatando a mesma data
// de jeitos diferentes podem discordar sobre o dia perto da meia-noite se o
// servidor não estiver em horário de Brasília.
export function formatDateBR(date: Date): string {
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}
