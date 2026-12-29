import { expect, it } from 'vitest'

const sources = import.meta.glob<string>(['./**/*.tsx', '!./**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
const RAW_COLOR = new RegExp(
  `-(?:${PALETTE})-\\d{2,3}\\b|-(?:white|black)\\b|#[0-9a-f]{3,8}\\b|\\b(?:rgba?|hsla?|oklch)\\(`,
  'gi',
)

it('finds the components', () => {
  expect(Object.keys(sources)).toContain('./components/Header.tsx')
})

// Raw colours would ignore the dark theme. Add a name to src/styles/theme.css instead.
it.each(Object.entries(sources))('%s only uses colours from the theme', (_file, source) => {
  expect(source.match(RAW_COLOR) ?? []).toEqual([])
})
