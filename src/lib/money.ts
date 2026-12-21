import { es } from '@/strings/es'

const NBSP = '\u00A0'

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
