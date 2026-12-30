// Plays the app by itself, to record a video of it. See "Record the demo video"
// in README.md.
//
//   npm run demo:video -- [--speed 1.2] [--from reservations] [--no-wait] [--shots folder]
/* global window -- in the page */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { connect } from 'node:net'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { createPace } from './pace.mjs'
import { seed } from './seed.mjs'
import { SCENES, signIn } from './walkthrough.mjs'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
/** Made again each time. Next to the development data, which it doesn't touch. */
const DATA = join(ROOT, '.dev-data', 'demo-video')
// The only origin that the backend allows, besides the desktop app's.
const UI_PORT = 1420
const BACKEND_PORT = 4010
const TOKEN = 'demo-video'
/** How wide the app is, in its own pixels: a larger screen shows it larger, so
 *  that it can be read in a video. */
const APP_WIDTH = 1600
/** What *Copias de seguridad* says instead of a folder of this project. */
const SHOWN_FOLDER = 'D:\\Copias de Pedidos'
const baseUrl = `http://127.0.0.1:${BACKEND_PORT}`

const { values: options } = parseArgs({
  options: {
    speed: { type: 'string', default: '1' },
    from: { type: 'string', default: 'tour' },
    'no-wait': { type: 'boolean', default: false },
    shots: { type: 'string' },
  },
})
const speed = Number(options.speed)
if (!(speed > 0)) fail('--speed takes a number above 0, such as 1.2.')
if (!SCENES.some(({ part }) => part === options.from)) fail('--from takes "tour" or "reservations".')

const children = []
let browser

function fail(message) {
  console.error(message)
  process.exit(1)
}

async function stop(code) {
  await browser?.close().catch(() => {})
  for (const child of children) child.kill()
  process.exit(code)
}

function build() {
  const local = join(homedir(), '.cargo', 'bin', process.platform === 'win32' ? 'cargo.exe' : 'cargo')
  const cargo = existsSync(local) ? local : 'cargo'
  const built = spawnSync(cargo, ['build', '-p', 'backend', '--bin', 'dev-server'], { cwd: ROOT, stdio: 'inherit' })
  if (built.status !== 0) fail('The backend could not be built.')
}

const isTaken = (port, host) =>
  new Promise((done) => {
    const socket = connect({ port, host })
    socket.once('connect', () => done(true)).once('error', () => done(false))
    socket.once('connect', () => socket.destroy())
  })

/** A server that lives as long as this. */
function start(name, command, args, env = {}) {
  const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] })
  child.once('error', (err) => fail(`${name} did not start: ${err.message}`))
  child.once('exit', (code) => {
    if (code) {
      console.error(`${name} stopped (code ${code}).`)
      void stop(1)
    }
  })
  children.push(child)
}

async function answers(url, headers) {
  for (let i = 0; i < 120; i += 1) {
    const response = await fetch(url, { headers }).catch(() => undefined)
    if (response?.ok) return
    await sleep(250)
  }
  throw new Error(`${url} does not answer.`)
}

/** How much larger to show it. Without an answer, as Windows would. */
function scaleArgs() {
  if (process.platform !== 'win32') return []
  const query = '(Get-CimInstance Win32_VideoController | Measure-Object CurrentHorizontalResolution -Maximum).Maximum'
  const { stdout } = spawnSync('powershell', ['-NoProfile', '-Command', query], { encoding: 'utf8' })
  const width = Number(stdout)
  return width > 0 ? [`--force-device-scale-factor=${Math.max(1, width / APP_WIDTH)}`] : []
}

/** Only what is shown: the copies go where they were going. */
async function hideFolder(context) {
  await context.route(`${baseUrl}/api/backups`, async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    const status = await response.json()
    await route.fulfill({ response, json: { ...status, folder: status.folder && SHOWN_FOLDER } })
  })
}

async function openWindow() {
  browser = await chromium.launchPersistentContext(join(DATA, 'browser'), {
    channel: 'msedge',
    headless: false,
    viewport: null,
    chromiumSandbox: true,
    ignoreDefaultArgs: ['--enable-automation'],
    args: [`--app=http://localhost:${UI_PORT}`, '--start-maximized', '--hide-crash-restore-bubble', ...scaleArgs()],
  })
  await hideFolder(browser)
  const page = browser.pages()[0] ?? (await browser.waitForEvent('page'))
  page.setDefaultTimeout(15_000)
  // What was loaded before the folder was hidden.
  await page.reload()
  await page.getByText('¿Quién está atendiendo?').first().waitFor()
  return page
}

async function pressedF9(page) {
  await page.evaluate(
    () =>
      new Promise((done) => {
        window.addEventListener('keydown', function start(event) {
          if (event.key !== 'F9') return
          event.preventDefault()
          event.stopPropagation()
          window.removeEventListener('keydown', start, true)
          done()
        }, true)
      }),
  )
}

const seconds = (since) => Math.round((Date.now() - since) / 1000)

process.on('SIGINT', () => void stop(0))

for (const port of [UI_PORT, BACKEND_PORT]) {
  if ((await isTaken(port, '127.0.0.1')) || (await isTaken(port, '::1'))) {
    fail(`Port ${port} is in use. Close the other copy of the app ("npm run tauri dev" or this script) and try again.`)
  }
}
build()
rmSync(DATA, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
mkdirSync(DATA, { recursive: true })
if (options.shots) mkdirSync(options.shots, { recursive: true })

let scene = 'start'
let page
try {
  const program = join(ROOT, 'target', 'debug', process.platform === 'win32' ? 'dev-server.exe' : 'dev-server')
  start('The backend', program, ['--data-dir', DATA, '--port', String(BACKEND_PORT), '--token', TOKEN])
  start('Vite', process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')], {
    VITE_BACKEND_URL: baseUrl,
    VITE_BACKEND_TOKEN: TOKEN,
  })
  await answers(`${baseUrl}/api/health`, { Authorization: `Bearer ${TOKEN}` })
  await answers(`http://localhost:${UI_PORT}`)
  scene = 'sample data'
  const days = await seed({ baseUrl, token: TOKEN, backupFolder: join(DATA, 'copias') })

  scene = 'open the window'
  page = await openWindow()
  const isClosed = new Promise((done) => page.once('close', done))
  const act = createPace(page, speed, options.shots && resolve(options.shots))
  if (options.from !== 'tour') await signIn(act)

  if (!options['no-wait']) {
    console.log('\nReady. Start the recorder, click an empty part of the app\'s header and press F9.')
    await pressedF9(page)
    await sleep(3000)
  }

  const began = Date.now()
  let playing = false
  for (const { name, part, play } of SCENES) {
    playing ||= part === options.from
    if (!playing) continue
    scene = name
    const since = Date.now()
    act.use(part)
    await play(act, days)
    console.log(`${name}: ${seconds(since)} s`)
  }
  console.log(`Done in ${seconds(began)} s.`)

  if (!options['no-wait']) {
    console.log('Stop the recorder, and then close the app\'s window.')
    await isClosed
  }
  await stop(0)
} catch (err) {
  if (page?.isClosed()) {
    console.log('The window was closed.')
    await stop(0)
  }
  console.error(`\nIt failed in "${scene}": ${err.message}`)
  const picture = join(DATA, 'failed.png')
  if (await page?.screenshot({ path: picture }).then(() => true, () => false)) console.error(`How it looked: ${picture}`)
  await stop(1)
}
