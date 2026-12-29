import { expect, it } from 'vitest'

const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
/** A ticket is paper: it has what a receipt printer can print. */
const PAPER = './components/tickets/TicketPaper.tsx'

const using = (weights: RegExp) =>
  Object.entries(sources).filter(([, source]) => weights.test(source)).map(([file]) => file)

// The look is in thin letters (DESIGN.md).
it('only the paper of a ticket is in bold', () => {
  expect(using(/\bfont-(?:bold|extrabold|black)\b/)).toEqual([PAPER])
})
