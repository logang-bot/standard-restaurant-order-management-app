import { expect, it } from 'vitest'
import { styles } from '@/test/styles'
import { cn } from './utils'

const sizes = [...styles.matchAll(/--text-([a-z]+): /g)].map((m) => m[1]!)

it('finds the sizes of ours', () => {
  expect(sizes).toContain('note')
})

it.each(sizes)('keeps the size %s next to a colour, and only one size', (size) => {
  expect(cn(`text-${size}`, 'text-muted-foreground')).toBe(`text-${size} text-muted-foreground`)
  expect(cn('text-base', `text-${size}`)).toBe(`text-${size}`)
})

it('replaces a gradient with another background', () => {
  expect(cn('bg-gold', 'bg-muted')).toBe('bg-muted')
})
