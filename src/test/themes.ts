import { hex, type Color } from './colors'
import { styles } from './styles'

/** The rule that starts with `selector {`. */
export function rule(selector: string) {
  const start = styles.indexOf(`\n${selector} {`)
  if (start < 0) throw new Error(`no rule for ${selector}`)
  return styles.slice(start, styles.indexOf('\n}', start))
}

/** The custom properties of a rule, and its colours. */
export function themeOf(selector: string) {
  const values = new Map([...rule(selector).matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!]))
  const value = (name: string) => {
    const found = values.get(name)
    if (!found) throw new Error(`no --${name} in ${selector}`)
    return found
  }
  return { names: [...values.keys()], value, color: (name: string): Color => hexOf(name, value(name)) }
}

function hexOf(name: string, value: string) {
  if (!/^#[0-9a-f]{6}$/.test(value)) throw new Error(`--${name} is ${value}`)
  return hex(value)
}
