/*
 * Ports of src/lib/money.ts and src/lib/dates.ts, so the demo formats
 * exactly like the app: written by hand, not with Intl.
 */
(function () {
  const ES = window.ES
  const NBSP = '\u00A0'
  const MINUTE = 60000
  const HOUR = 60 * MINUTE
  const DAY = 24 * HOUR

  /** 123450 → "Bs 1.234,50" (non-breaking space after the symbol). */
  function formatMoney(centavos) {
    if (!Number.isSafeInteger(centavos)) throw new TypeError(`centavos must be a safe integer, got ${centavos}`)
    const sign = centavos < 0 ? '-' : ''
    const abs = Math.abs(centavos)
    const grouped = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
    return `${sign}${ES.money.symbol}${NBSP}${grouped},${String(abs % 100).padStart(2, '0')}`
  }

  /** "20 dic", or "20 dic 2025" when the year differs from now's. */
  function formatShortDate(date, now = new Date()) {
    const base = `${date.getDate()} ${ES.dates.months[date.getMonth()]}`
    return date.getFullYear() === now.getFullYear() ? base : `${base} ${date.getFullYear()}`
  }

  /** 24-hour time, "00:30", "12:41". */
  function formatTime(date) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  }

  /** "hace un momento", "hace 3 min", "hace 5 h", or the short date from 24 h on. */
  function formatRelative(date, now = new Date()) {
    const elapsed = now.getTime() - date.getTime()
    if (elapsed < MINUTE) return ES.dates.justNow
    if (elapsed < HOUR) return ES.dates.minutesAgo(Math.floor(elapsed / MINUTE))
    if (elapsed < DAY) return ES.dates.hoursAgo(Math.floor(elapsed / HOUR))
    return formatShortDate(date, now)
  }

  /** "20/12" */
  function formatDayMonth(date) {
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`
  }

  /** The business day a moment belongs to (design §4): before the start hour it is still the previous day. */
  function businessDate(date, startHour) {
    const d = new Date(date)
    if (d.getHours() < startHour) d.setDate(d.getDate() - 1)
    d.setHours(0, 0, 0, 0)
    return d
  }

  /** Case- and accent-insensitive key for search and name matching. */
  function norm(s) {
    return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  }

  window.FMT = { formatMoney, formatShortDate, formatTime, formatRelative, formatDayMonth, businessDate, norm, escapeHtml }
})()
