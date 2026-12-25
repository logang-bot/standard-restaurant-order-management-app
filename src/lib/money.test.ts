import { describe, expect, it } from 'vitest'
import { formatAmount, formatMoney, parseMoney } from './money'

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

describe('parseMoney', () => {
  it.each([
    ['12', 1200],
    ['12,5', 1250],
    ['12,50', 1250],
    ['12.50', 1250],
    ['12.5', 1250],
    ['Bs 12,50', 1250],
    ['bs12,50', 1250],
    ['  12  ', 1200],
    ['1.234,50', 123450],
    ['1234,50', 123450],
    ['1.234', 123400],
    ['0,01', 1],
    ['0,29', 29],
    ['99.999,99', 9_999_999],
  ])('%s → %i centavos', (text, centavos) => {
    expect(parseMoney(text)).toBe(centavos)
  })

  it.each([
    '', '   ', '0', '0,00', '-5', '12,345', '1,2,3', 'doce', '100000', '100.000', '12,', ',5', '1.23.456',
    '1.2345', '0.123', '1,234.50', '12 50', '12e3', 'Bs', '9'.repeat(40),
  ])('refuses "%s"', (text) => {
    expect(parseMoney(text)).toBeNull()
  })

  it('reads back what it formats', () => {
    for (const centavos of [1, 9, 10, 99, 100, 101, 700, 1999, 99_999, 100_000, 123_450, 9_999_999]) {
      expect(parseMoney(formatMoney(centavos))).toBe(centavos)
      expect(parseMoney(formatAmount(centavos))).toBe(centavos)
    }
    expect(formatAmount(123450)).toBe('1.234,50')
  })
})
