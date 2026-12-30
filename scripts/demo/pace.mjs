// How fast the walkthrough goes: pauses, typing and scrolling that a viewer can
// follow. Every time here is in milliseconds, before `--speed`.
import { setTimeout as sleep } from 'node:timers/promises'
/* global getComputedStyle, requestAnimationFrame -- in the page */

/** `look` is after something new is in view, `beat` between two steps. */
const PACES = {
  tour: { beat: 450, look: 1300, key: 45, scroll: 1100 },
  reservations: { beat: 1000, look: 3000, key: 90, scroll: 2600 },
}

export function createPace(page, speed, shots) {
  let pace = PACES.tour
  let taken = 0
  const wait = (ms) => sleep(ms / speed)

  const act = {
    page,
    use(name) {
      pace = PACES[name]
    },
    beat: (times = 1) => wait(pace.beat * times),
    look: (times = 1) => wait(pace.look * times),
    /** No longer than this, whatever the speed: for a message that goes away. */
    lookAtMost: (ms) => sleep(Math.min(pace.look / speed, ms)),

    /** The pointer goes first, so the button lights up before it is pressed. */
    async click(target) {
      await target.hover()
      await wait(pace.beat / 2)
      await target.click()
      await wait(pace.beat)
    },
    async type(target, text) {
      await target.click()
      await target.pressSequentially(text, { delay: pace.key / speed })
      await wait(pace.beat)
    },
    /** Over what is there, as someone correcting it. */
    async retype(target, text) {
      await target.click()
      await target.selectText()
      await wait(pace.beat / 2)
      await target.pressSequentially(text, { delay: pace.key / speed })
      await wait(pace.beat)
    },
    /** To the bottom or the top of whatever scrolls around `target`. */
    async scroll(target, to) {
      await target.evaluate(
        async (element, { to, duration }) => {
          let box = element
          while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) {
            box = box.parentElement
          }
          if (!box) return
          const from = box.scrollTop
          const distance = (to === 'bottom' ? box.scrollHeight - box.clientHeight : 0) - from
          const start = performance.now()
          await new Promise((done) => {
            const step = (now) => {
              const part = Math.min(1, (now - start) / duration)
              box.scrollTop = from + distance * (0.5 - Math.cos(part * Math.PI) / 2)
              if (part < 1) requestAnimationFrame(step)
              else done()
            }
            requestAnimationFrame(step)
          })
        },
        { to, duration: pace.scroll / speed },
      )
      await wait(pace.beat)
    },
    /** Only with `--shots`, for checking a run without watching it. */
    async shot(name) {
      if (!shots) return
      taken += 1
      await page.screenshot({ path: `${shots}/${String(taken).padStart(2, '0')}-${name}.png` })
    },
  }
  return act
}
