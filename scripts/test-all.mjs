// Runs every check the project has, on Linux and Windows alike, and fails if
// any of them fails. A Node script instead of a `&&` chain so it behaves the
// same under every shell.
import { spawnSync } from 'node:child_process'

const steps = [
  ['Rust tests', 'cargo', ['test', '--workspace']],
  ['Type check', 'npx', ['tsc', '-b']],
  ['Lint', 'npx', ['eslint', '.']],
  ['Frontend tests', 'npx', ['vitest', 'run']],
]

const failed = []
for (const [name, cmd, args] of steps) {
  console.log(`\n=== ${name}: ${cmd} ${args.join(' ')}`)
  const result = spawnSync(cmd, args, {
    stdio: 'inherit',
    // npx and cargo are .cmd shims on Windows, which need a shell to run.
    shell: process.platform === 'win32',
  })
  if (result.status !== 0) failed.push(name)
}

if (failed.length > 0) {
  console.error(`\nFailed: ${failed.join(', ')}`)
  process.exit(1)
}
console.log('\nAll checks passed.')
