/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import headerSource from './components/Header.tsx?raw'

// Vitest stubs CSS imports (even ?raw), so read the stylesheet from disk.
// Tests run from the project root (npm test, CI).
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')

describe('reduced motion', () => {
  it('the global stylesheet disables animations and transitions under prefers-reduced-motion', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(block).not.toBe(css)
    expect(block).toMatch(/animation:\s*none !important/)
    expect(block).toMatch(/transition:\s*none !important/)
  })

  it('the connection indicator only transitions when motion is allowed', () => {
    expect(headerSource).toContain('motion-safe:transition-colors')
    expect(headerSource).not.toMatch(/(?<!motion-safe:)\btransition-colors\b/)
  })
})
