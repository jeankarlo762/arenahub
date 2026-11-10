import { describe, it, expect } from 'vitest'
import { splitShares } from './booking-order.service'

describe('splitShares', () => {
  it('divide igualmente quando fecha redondo', () => {
    expect(splitShares(12000, 4)).toEqual([3000, 3000, 3000, 3000])
  })

  it('distribui os centavos que sobram para as primeiras pessoas', () => {
    expect(splitShares(10000, 3)).toEqual([3334, 3333, 3333])
  })

  it('a soma das partes é sempre o total', () => {
    for (const [total, n] of [[9999, 7], [1, 3], [15050, 6]] as const) {
      expect(splitShares(total, n).reduce((a, b) => a + b, 0)).toBe(total)
    }
  })

  it('sem pessoas não há partes', () => {
    expect(splitShares(1000, 0)).toEqual([])
  })
})
