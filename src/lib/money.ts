import { es } from '@/strings/es'

const NBSP = '\u00A0'

/** The backend checks the same limit (backend/src/menu.rs). */
export const MAX_PRICE_CENTAVOS = 9_999_999

/** `12`, `12,5`, `12.50`: a dot or a comma before one or two decimals. */
const PLAIN = /^(\d+)(?:[.,](\d{1,2}))?$/
/** `1.234`, `1.234,50`: a dot before three digits separates thousands. */
const GROUPED = /^([1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d{1,2}))?$/

/**
 * Reads a price typed by a person as integer centavos, or `null` when it
 * isn't clearly an amount from 0,01 to 99.999,99. Built from the digits, never
 * from a floating-point number.
 */
export function parseMoney(text: string): number | null {
  const amount = text.trim().replace(/^bs\.?\s*/i, '')
  const match = PLAIN.exec(amount) ?? GROUPED.exec(amount)
  if (!match) return null
  const bolivianos = match[1]!.replaceAll('.', '')
  const centavos = Number(bolivianos + (match[2] ?? '').padEnd(2, '0'))
  return centavos >= 1 && centavos <= MAX_PRICE_CENTAVOS ? centavos : null
}

/** Like {@link formatMoney} without the symbol, for a field: `1.234,50`. */
export function formatAmount(centavos: number): string {
  return formatMoney(centavos).replace(`${es.money.symbol}${NBSP}`, '')
}

/**
 * Formats an amount of integer centavos as Bolivianos, e.g. 123450 →
 * "Bs 1.234,50" (with a non-breaking space). Written by hand rather than with
 * Intl so the output is identical in every webview.
 */
export function formatMoney(centavos: number): string {
  if (!Number.isSafeInteger(centavos)) {
    throw new TypeError(`centavos must be a safe integer, got ${centavos}`)
  }
  const sign = centavos < 0 ? '-' : ''
  const abs = Math.abs(centavos)
  const bolivianos = Math.floor(abs / 100)
  const cents = abs % 100
  const grouped = String(bolivianos).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${sign}${es.money.symbol}${NBSP}${grouped},${String(cents).padStart(2, '0')}`
}
