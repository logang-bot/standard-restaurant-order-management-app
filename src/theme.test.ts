/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Read from disk because Vitest stubs CSS imports (see reducedMotion.test.ts).
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')

/** The custom properties of the first rule that starts with `selector {`. */
function variables(selector: string) {
  const start = css.indexOf(`\n${selector} {`)
  expect(start).toBeGreaterThan(-1)
  const block = css.slice(start, css.indexOf('\n}', start))
  return new Map([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!]))
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high! + 0.05) / (low! + 0.05)
}

const SURFACES = ['background', 'card', 'popover']
const CATEGORY_COLORS = ['orange', 'red', 'mustard', 'brown', 'blue', 'purple', 'green', 'pink']
const STATUSES = ['new', 'preparing', 'ready', 'delivered', 'cancelled']

/** Text colour, then every surface it is used on. */
const TEXT: [string, string[]][] = [
  ['foreground', [...SURFACES, 'secondary', 'secondary-hover', 'muted', 'warning-soft']],
  ['card-foreground', ['card']],
  ['popover-foreground', ['popover', 'pin-wrong', 'pin-right']],
  ['muted-foreground', [...SURFACES, 'secondary', 'muted', 'pin-wrong', 'pin-right']],
  ['primary-foreground', ['primary', 'primary-hover']],
  ['primary', [...SURFACES, 'pin-wrong']],
  ['secondary-foreground', ['secondary', 'secondary-hover']],
  ['accent-foreground', ['accent']],
  ['destructive-foreground', ['destructive', 'destructive-hover']],
  ['destructive-text', [...SURFACES, 'warning-soft', 'pin-wrong']],
  ['warning-text', ['warning-soft', 'card']],
  ['success-text', [...SURFACES, 'pin-right']],
  ['toast-foreground', ['toast', 'toast-hover']],
  ...STATUSES.map((s): [string, string[]] => [`status-${s}-text`, [`status-${s}-bg`]]),
]
const pairs = (list: [string, string[]][]) => list.flatMap(([a, bs]) => bs.map((b) => [a, b] as const))

describe.each([':root', '.dark'])('theme %s', (selector) => {
  const theme = variables(selector)
  const color = (name: string) => {
    const value = theme.get(name)
    expect(value, name).toMatch(/^#[0-9a-f]{6}$/)
    return value!
  }

  it.each(pairs(TEXT))('%s is readable on %s', (text, surface) => {
    expect(contrast(color(text), color(surface))).toBeGreaterThanOrEqual(4.5)
  })

  it.each([...SURFACES, 'secondary', 'accent', 'warning-soft', 'pin-wrong'])(
    'the focus ring shows on %s',
    (surface) => {
      expect(contrast(color('ring'), color(surface))).toBeGreaterThanOrEqual(3)
    },
  )

  it.each(['card', 'popover'])('the edge of a field shows on %s', (surface) => {
    expect(contrast(color('input'), color(surface))).toBeGreaterThanOrEqual(3)
  })

  it('has the eight category colours', () => {
    const names = [...theme.keys()].filter((name) => name.startsWith('category-'))
    expect(names).toEqual(CATEGORY_COLORS.map((name) => `category-${name}`))
    expect(new Set(names.map(color)).size).toBe(8)
  })

  // Shapes, not text: 3:1 is enough.
  it.each([
    ['star', 'card'],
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
  ])('%s shows on %s', (shape, surface) => {
    expect(contrast(color(shape), color(surface))).toBeGreaterThanOrEqual(3)
  })

  it('sets its own color-scheme', () => {
    const start = css.indexOf(`\n${selector} {`)
    const scheme = selector === '.dark' ? 'dark' : 'light'
    expect(css.slice(start, css.indexOf('--', start))).toContain(`color-scheme: ${scheme};`)
  })
})

describe('theme names', () => {
  it('are the same in light and dark', () => {
    expect([...variables('.dark').keys()].sort()).toEqual([...variables(':root').keys()].sort())
  })

  it('has exactly the three corners of the brief', () => {
    const radii = [...css.matchAll(/--radius-([\w*-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]])
    expect(radii).toEqual([
      ['*', 'initial'],
      ['sm', '4px'],
      ['md', '8px'],
      ['lg', '12px'],
    ])
  })
})

describe('text selection', () => {
  it('is off, except in fields, with the prefix WebKitGTK needs', () => {
    const rule = (value: string) => `-webkit-user-select: ${value};\\s*user-select: ${value};`
    expect(css).toMatch(new RegExp(`body \\{[^}]*${rule('none')}`))
    expect(css).toMatch(new RegExp(`input,\\s*textarea \\{\\s*${rule('text')}`))
  })
})
