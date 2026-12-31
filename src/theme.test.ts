import { describe, expect, it } from 'vitest'
import { BLACK, WHITE, contrast, luminance, rgbaOver } from './test/colors'
import { styles } from './test/styles'
import { rule, themeOf } from './test/themes'

const SURFACES = ['background', 'card', 'popover']
const CATEGORY_COLORS = ['orange', 'red', 'mustard', 'brown', 'blue', 'purple', 'green', 'pink']
const STATUSES = ['new', 'preparing', 'ready', 'delivered', 'cancelled']
/** The stops of each gradient. */
const GOLD = ['gold-1', 'gold-2', 'gold-3']
const CHOICE = ['choice-1', 'choice-2']
const SOFT = ['soft-1', 'soft-2', 'soft-3']
const WASH = ['wash-1', 'wash-2', 'wash-3']

/** Text colour, then every surface it is used on. */
const TEXT: [string, string[]][] = [
  ['foreground', [...SURFACES, ...CHOICE, ...SOFT, ...WASH, 'secondary', 'secondary-hover', 'muted', 'warning-soft']],
  ['card-foreground', ['card', 'accent']],
  ['popover-foreground', ['popover', 'pin-wrong', 'pin-right']],
  ['muted-foreground', [...SURFACES, ...SOFT, ...WASH, 'secondary', 'muted', 'pin-wrong', 'pin-right']],
  ['gold-foreground', GOLD],
  ['primary', [...SURFACES, ...WASH, 'pin-wrong']],
  ['secondary-foreground', ['secondary', 'secondary-hover']],
  ['accent-foreground', ['accent', ...CHOICE]],
  ['destructive-foreground', ['destructive', 'destructive-hover']],
  ['destructive-text', [...SURFACES, ...SOFT, 'secondary', 'warning-soft', 'pin-wrong']],
  ['warning-text', ['warning-soft', 'card', ...WASH]],
  ['success-text', [...SURFACES, 'pin-right']],
  ['toast-foreground', ['toast', 'toast-hover']],
  // The order view: its bar, its lines and today's orders.
  ['card-foreground', ['bar', 'bar-line', 'bar-button', 'bar-button-hover', 'panel']],
  ['muted-foreground', ['bar', 'bar-line', 'panel']],
  ['accent-foreground', ['bar', 'bar-line']],
  ['destructive-text', ['bar', 'bar-line', 'panel']],
  ['warning-text', ['bar', 'bar-line']],
  ['bar-off-foreground', ['bar-off']],
  ['paper-foreground', ['paper']],
  ['printer-foreground', ['printer']],
  ...STATUSES.map((s): [string, string[]] => [`status-${s}-text`, [`status-${s}-bg`]]),
]
const pairs = (list: [string, string[]][]) => list.flatMap(([a, bs]) => bs.map((b) => [a, b] as const))

describe.each([':root', '.dark'])('theme %s', (selector) => {
  const { names, value, color } = themeOf(selector)

  it.each(pairs(TEXT))('%s is readable on %s', (text, surface) => {
    expect(contrast(color(text), color(surface))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['popover-foreground', 'muted-foreground', 'destructive-text', 'success-text', 'warning-text', 'primary'])(
    '%s is readable on the glass, whatever is behind',
    (text) => {
      for (const behind of [BLACK, WHITE]) {
        expect(contrast(color(text), rgbaOver(value('glass'), behind))).toBeGreaterThanOrEqual(4.5)
      }
    },
  )

  it.each([...SURFACES, ...WASH, 'secondary', 'accent', 'warning-soft', 'pin-wrong', 'bar', 'bar-line', 'panel'])(
    'the focus ring shows on %s',
    (surface) => {
      expect(contrast(color('ring'), color(surface))).toBeGreaterThanOrEqual(3)
    },
  )

  it('the focus ring shows on the glass, whatever is behind', () => {
    for (const behind of [BLACK, WHITE]) {
      expect(contrast(color('ring'), rgbaOver(value('glass'), behind))).toBeGreaterThanOrEqual(3)
    }
  })

  // Against the field's own background, which it also has on glass.
  it.each(['card', 'popover', 'bar', 'panel'])('the edge of a field shows on %s', (surface) => {
    expect(contrast(color('input'), color(surface))).toBeGreaterThanOrEqual(3)
  })

  it('has the eight category colours', () => {
    const categories = names.filter((name) => name.startsWith('category-'))
    expect(categories).toEqual(CATEGORY_COLORS.map((name) => `category-${name}`))
    expect(new Set(categories.map(value)).size).toBe(8)
  })

  // Shapes, not text: 3:1 is enough.
  it.each([
    ['star', 'card'],
    ['muted-foreground', 'card'],
    ...SURFACES.map((surface) => ['gold-edge', surface]),
    ['gold-edge', 'bar'],
    // The bars of a chart, on the background of the chosen one or of a row.
    ['gold-edge', 'muted'],
    ['primary', 'muted'],
    ['primary', 'card'],
    ['switch-on', 'card'],
    ['switch-off', 'card'],
    ['switch-on', 'popover'],
    ['switch-off', 'popover'],
    ['switch-knob', 'switch-on'],
    ['switch-knob', 'switch-off'],
    ['toast-success', 'toast'],
    ['toast-error', 'toast'],
    // The dots of the PIN pad and its check.
    ['input', 'popover'],
    ['popover', 'success'],
    ['printer-edge', 'muted'],
    ['printer-light', 'printer'],
  ])('%s shows on %s', (shape, surface) => {
    expect(contrast(color(shape!), color(surface!))).toBeGreaterThanOrEqual(3)
  })

  it('sets its own color-scheme', () => {
    const scheme = selector === '.dark' ? 'dark' : 'light'
    expect(rule(selector).split('--')[0]).toContain(`color-scheme: ${scheme};`)
  })
})

describe('theme names', () => {
  const [light, dark] = [themeOf(':root'), themeOf('.dark')]

  it('are the same in light and dark', () => {
    expect([...dark.names].sort()).toEqual([...light.names].sort())
  })

  it('have the same light paper in both', () => {
    for (const name of ['paper', 'paper-foreground']) expect(dark.value(name)).toBe(light.value(name))
    expect(luminance(light.color('paper'))).toBeGreaterThan(0.95)
  })

  it('has exactly the corners of the brief', () => {
    const radii = [...styles.matchAll(/--radius-([\w*-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]])
    expect(radii).toEqual([['*', 'initial'], ['sm', '6px'], ['md', '12px'], ['lg', '20px'], ['xl', '28px']])
  })

  it('asks for figures of the same height wherever the serif is used', () => {
    expect(styles).toMatch(/--font-serif--font-feature-settings: 'lnum';/)
  })

  it('has nothing behind a dialog where it can not be blurred', () => {
    expect(styles).toMatch(/@supports not \([^{]*backdrop-filter[^{]*\{\s*:root,\s*\.dark \{\s*--glass: var\(--popover\);/)
  })
})

describe('text selection', () => {
  it('is off, except in fields, with the prefix WebKitGTK needs', () => {
    const select = (choice: string) => `-webkit-user-select: ${choice};\\s*user-select: ${choice};`
    expect(styles).toMatch(new RegExp(`body \\{[^}]*${select('none')}`))
    expect(styles).toMatch(new RegExp(`input,\\s*textarea \\{\\s*${select('text')}`))
  })
})
