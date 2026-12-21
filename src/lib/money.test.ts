import { describe, expect, it } from 'vitest'
import { formatMoney } from './money'

const nbsp = (s: string) => s.replace(' ', '\u00A0')

describe('formatMoney', () => {
  it.each([
    [123450, 'Bs 1.234,50'],
    [0, 'Bs 0,00'],
    [5, 'Bs 0,05'],
    [100, 'Bs 1,00'],
    [99999, 'Bs 999,99'],
    [123456789, 'Bs 1.234.567,89'],
    [-500, '-Bs 5,00'],
  ])('%i centavos → %s', (centavos, expected) => {
    expect(formatMoney(centavos)).toBe(nbsp(expected))
  })

  it('separates the symbol with a non-breaking space', () => {
    expect(formatMoney(100).charAt(2)).toBe('\u00A0')
  })

  it.each([12.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    'rejects %s',
    (value) => {
      expect(() => formatMoney(value)).toThrow(TypeError)
    },
  )
})
