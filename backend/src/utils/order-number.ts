// Numeração automática da comanda: o número é sempre o MENOR inteiro positivo
// que não está em uso por uma comanda ABERTA (no escopo da arena/unidade).
// Comandas fechadas liberam o número para a próxima abertura — o mesmo
// comportamento de "mesa/cartão físico reutilizado" que o sistema já tinha,
// só que escolhido pelo sistema em vez de digitado.
export function lowestFreeNumber(usedNumbers: Iterable<number>): number {
  const used = new Set<number>()
  for (const n of usedNumbers) {
    if (Number.isInteger(n) && n > 0) used.add(n)
  }
  let candidate = 1
  while (used.has(candidate)) candidate++
  return candidate
}
