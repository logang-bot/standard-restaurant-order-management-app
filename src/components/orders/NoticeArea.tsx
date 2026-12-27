import { Undo2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ToastBox, useToast } from '@/components/ui/toast'
import { reducedMotion } from '@/lib/motion'
import { es } from '@/strings/es'

/** How long a registration or an emptied bar can be undone. */
export const UNDO_MS = 8000

export interface UndoNotice {
  /** What makes it another notice. */
  id: string | number
  text: string
  /** The button. */
  action: string
  disabled?: boolean
  /** The time it had at first. */
  duration: number
  /** When its time is over. */
  until: number
  onAction: () => void
}

/**
 * The messages just above the order bar: what can be undone closest to it, and
 * the toasts on top, so that none takes the place of another.
 */
export function NoticeArea({ notices }: { notices: UndoNotice[] }) {
  const { setPlace } = useToast()
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-full z-40 mb-3 flex flex-col items-center gap-2 px-4">
      <div ref={setPlace} className="flex flex-col items-center gap-2" />
      {/* Always in the page, so screen readers announce it when it appears. The
          seconds are not in it: they would be read out one by one. */}
      <div role="status" className="sr-only">
        {notices.map((notice) => (
          <p key={notice.id}>{notice.text}</p>
        ))}
      </div>
      {notices.map((notice) => (
        // Another time is another countdown.
        <Notice key={`${notice.id}-${notice.until}`} notice={notice} />
      ))}
    </div>
  )
}

const secondsTo = (time: number) => Math.max(1, Math.ceil((time - Date.now()) / 1000))

function Notice({ notice }: { notice: UndoNotice }) {
  const { text, action, disabled, duration, until, onAction } = notice
  const [still] = useState(reducedMotion)
  const [secondsLeft, setSecondsLeft] = useState(() => secondsTo(until))
  /** Negative when it appears with part of its time gone. */
  const [barDelay] = useState(() => until - Date.now() - duration)

  useEffect(() => {
    const tick = setInterval(() => setSecondsLeft(secondsTo(until)), 250)
    return () => clearInterval(tick)
  }, [until])

  return (
    <ToastBox className="relative overflow-hidden py-2 pr-2">
      <p aria-hidden="true" className="min-w-0 wrap-anywhere">
        {text}
      </p>
      <button
        type="button"
        disabled={disabled}
        className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md bg-toast-foreground px-4 font-bold text-toast tabular-nums focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-toast-foreground"
        onClick={onAction}
      >
        <Undo2Icon aria-hidden="true" className="size-5" />
        {action}
        {still && <span aria-hidden="true">{es.orders.bar.secondsLeft(secondsLeft)}</span>}
      </button>
      {!still && (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-0.75 origin-left animate-countdown bg-toast-success"
          style={{ animationDuration: `${duration}ms`, animationDelay: `${barDelay}ms` }}
        />
      )}
    </ToastBox>
  )
}
