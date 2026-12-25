import { DeleteIcon, LockIcon } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { errorText } from '@/lib/api'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

const DIGITS = 4
/** How long the card stays red, and how long the success view shows (DESIGN.md). */
export const PIN_BAD_MS = 1200
export const PIN_OK_MS = 700
const SHAKE: Keyframe[] = [
  { transform: 'none' },
  { transform: 'translateX(-10px)' },
  { transform: 'translateX(9px)' },
  { transform: 'translateX(-6px)' },
  { transform: 'translateX(4px)' },
  { transform: 'none' },
]

/** A refusal decided in the UI, with its own text. */
export class PinRefused extends Error {}

const reducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Asks for 4 digits, with keys on screen that also work from the keyboard.
 *
 * `onPin` gets them. If it resolves to a function, the PIN was right: the pad
 * says so and calls it. If it resolves to nothing, the pad starts again, for a
 * second entry. If it rejects, the pad says why.
 */
export function PinPad({
  title,
  text,
  success,
  locked = false,
  onPin,
  onCancel,
  children,
}: {
  title: string
  text: string
  /** Under *PIN correcto*. */
  success?: string
  /** Covers something that must not be used, so only *Cancelar* closes it. */
  locked?: boolean
  onPin: (pin: string) => Promise<(() => void) | void>
  onCancel: () => void
  children?: ReactNode
}) {
  const card = useRef<HTMLDivElement>(null)
  // Only how many digits there are is ever in the page.
  const digits = useRef('')
  const [typed, setTyped] = useState(0)
  const [checking, setChecking] = useState(false)
  // State is too late to ignore a digit that arrives before the next render.
  const busy = useRef(false)
  const [error, setError] = useState<string>()
  const [red, setRed] = useState(false)
  const [enter, setEnter] = useState<() => void>()

  useEffect(() => {
    if (!red) return
    const timer = setTimeout(() => setRed(false), PIN_BAD_MS)
    return () => clearTimeout(timer)
  }, [red])

  useEffect(() => {
    if (!enter) return
    const timer = setTimeout(enter, PIN_OK_MS)
    return () => clearTimeout(timer)
  }, [enter])

  function type(next: string) {
    digits.current = next
    setTyped(next.length)
  }

  function press(key: string) {
    if (busy.current) return
    setError(undefined)
    setRed(false)
    type(key === 'Backspace' ? digits.current.slice(0, -1) : digits.current + key)
    if (digits.current.length === DIGITS) void check(digits.current)
  }

  async function check(pin: string) {
    busy.current = true
    setChecking(true)
    try {
      const next = await onPin(pin)
      // Stays busy, so nothing typed now reaches what opens.
      if (next && reducedMotion()) return next()
      if (next) return setEnter(() => next)
      type('')
    } catch (err) {
      type('')
      setError(err instanceof PinRefused ? err.message : errorText(err))
      setRed(true)
      // Not a CSS animation: that would replay the card's opening one.
      if (!reducedMotion()) card.current?.animate?.(SHAKE, { duration: 420, easing: 'ease-out' })
    }
    busy.current = false
    setChecking(false)
  }

  const keyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    if (/^\d$/.test(event.key) || event.key === 'Backspace') press(event.key)
  })
  // On the document: a click outside the card takes the focus away from it.
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyDown(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  const key = 'h-15 short:h-12 rounded-lg bg-secondary text-2xl font-bold tabular-nums hover:bg-secondary-hover'

  return (
    <Dialog open onOpenChange={(open) => !open && !busy.current && onCancel()}>
      <DialogContent
        ref={card}
        showCloseButton={false}
        className={cn(
          'w-92 text-center transition-colors [transition-duration:600ms] short:p-4 sm:max-w-none',
          // Only a very long name or error still needs to scroll.
          'max-h-[calc(100vh-1rem)] overflow-x-hidden overflow-y-auto',
          red && 'bg-pin-wrong [transition-duration:150ms]',
          enter && 'bg-pin-right [transition-duration:150ms]',
        )}
        // Not a key: Enter would then type a digit.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          card.current?.focus()
        }}
        onEscapeKeyDown={(event) => locked && event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <div
          className={cn(
            'flex flex-col transition duration-200 ease-in',
            // Keeps its space, so the card keeps its size.
            enter && 'invisible -translate-x-12 opacity-0',
          )}
        >
          <span
            aria-hidden="true"
            className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-accent text-accent-foreground short:hidden"
          >
            <LockIcon className="size-6" />
          </span>
          <DialogTitle className="pr-0 wrap-anywhere">{title}</DialogTitle>
          <DialogDescription className="mt-1 text-muted-foreground wrap-anywhere">{text}</DialogDescription>
          <div aria-hidden="true" className="mt-4 mb-2 flex justify-center gap-4">
            {Array.from({ length: DIGITS }, (_, i) => (
              <span
                key={i}
                data-slot="pin-dot"
                data-filled={i < typed}
                className={cn(
                  'size-4 rounded-full border-2 border-input transition-colors duration-100',
                  i < typed && 'border-primary bg-primary',
                  red && 'border-destructive-text',
                )}
              />
            ))}
          </div>
          <p role="status" className="mb-2 min-h-12 font-semibold text-destructive-text">
            {error}
            {!error && checking && <span className="sr-only">{es.access.checking}</span>}
            {!error && !checking && typed > 0 && (
              <span className="sr-only">{es.access.typed(typed)}</span>
            )}
          </p>
          <div className="mb-3 grid grid-cols-3 gap-3 short:mb-2 short:gap-2">
            {[...'1234567890'].map((digit) => (
              <Button
                key={digit}
                variant="secondary"
                className={cn(key, digit === '0' && 'col-start-2')}
                onClick={() => press(digit)}
              >
                {digit}
              </Button>
            ))}
            <Button
              variant="secondary"
              className={key}
              aria-label={es.access.deleteDigit}
              onClick={() => press('Backspace')}
            >
              <DeleteIcon aria-hidden="true" className="size-6" />
            </Button>
          </div>
          <Button variant="ghost" disabled={checking} onClick={onCancel}>
            {es.common.cancel}
          </Button>
          {children}
        </div>
        {/* Always in the page, so screen readers announce it. */}
        <div role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {enter && (
            <div className="flex flex-col items-center gap-2 p-6 duration-200 animate-in fade-in-0 slide-in-from-right-12">
              <RightCheck />
              <p className="mt-3 text-xl font-bold text-success-text">{es.access.pinRight}</p>
              {success && <p className="text-muted-foreground">{success}</p>}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Lucide's circle-check, inline so the circle and the tick draw themselves. */
function RightCheck() {
  return (
    <span className="flex size-24 items-center justify-center rounded-full bg-success">
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-16 fill-none stroke-popover stroke-2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="10" pathLength="1" strokeDasharray="1" className="animate-draw" />
        <path d="m9 12 2 2 4-4" pathLength="1" strokeDasharray="1" className="animate-draw" />
      </svg>
    </span>
  )
}
