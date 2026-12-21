import { describe, expect, it } from 'vitest'
import codes from '../../shared/error-codes.json'
import { es } from './es'

describe('strings file', () => {
  it('has Spanish text for every API error code', () => {
    for (const code of codes.api) {
      expect(es.errors[code], code).toBeTruthy()
    }
  })

  it('has Spanish text for every startup error code', () => {
    for (const code of codes.startup) {
      expect(es.startup.errors[code], code).toBeTruthy()
    }
  })

  it('has twelve month abbreviations', () => {
    expect(es.dates.months).toHaveLength(12)
  })
})
