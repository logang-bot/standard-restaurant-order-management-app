/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const FILES = ['styles/theme.css', 'styles/tokens.css', 'styles/motion.css', 'index.css']

/** The app's own styles in one text. Read from disk because Vitest stubs CSS
 *  imports, even with `?raw`. Tests run from the project root. */
export const styles = FILES.map((file) => `\n${readFileSync(resolve(process.cwd(), 'src', file), 'utf8')}`).join('')
