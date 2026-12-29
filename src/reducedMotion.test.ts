import { describe, expect, it } from 'vitest'
import headerSource from './components/Header.tsx?raw'
import { styles as css } from './test/styles'

describe('reduced motion', () => {
  it('the global stylesheet disables animations and transitions under prefers-reduced-motion', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(block).not.toBe(css)
    expect(block).toMatch(/animation:\s*none !important/)
    expect(block).toMatch(/transition:\s*none !important/)
  })

  it('the header only animates when motion is allowed', () => {
    expect(headerSource).not.toMatch(/(?<!motion-safe:)\b(?:transition|animate)-/)
  })
})
