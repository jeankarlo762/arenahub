import { describe, expect, it } from 'vitest'
import { lowestFreeNumber } from './order-number'

describe('lowestFreeNumber', () => {
  it('starts at 1 when no order is open', () => {
    expect(lowestFreeNumber([])).toBe(1)
  })

  it('returns the next number after a contiguous run', () => {
    expect(lowestFreeNumber([1, 2, 3])).toBe(4)
  })

  it('reuses the first gap left by a closed order', () => {
    expect(lowestFreeNumber([1, 2, 4, 5])).toBe(3)
  })

  it('ignores order, duplicates and invalid numbers', () => {
    expect(lowestFreeNumber([3, 1, 1, 0, -2, 2.5, 2])).toBe(4)
  })
})
