import { describe, expect, it } from 'vitest'
import { formatBytes } from './bytes'

describe('formatBytes', () => {
  it.each([
    [0, '0 KB'],
    [512, '1 KB'],
    [40_960, '40 KB'],
    [1_048_575, '1,0 MB'],
    [1_258_291, '1,2 MB'],
    [15_728_640, '15,0 MB'],
  ])('%i bytes is %s', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text)
  })
})
