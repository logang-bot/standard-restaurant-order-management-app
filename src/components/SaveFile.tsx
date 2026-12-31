import { CircleCheckIcon, LoaderCircleIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import type { Outcome, Saving } from '@/lib/useSaveFile'
import { cn } from '@/lib/utils'

/** The button that makes a file, and below it what happened with the last one.
 *  The button isn't disabled while it is busy, or it would lose the focus. What
 *  happened is said here and not in a message: one goes away by itself, and is
 *  under the backdrop of a dialog. */
export function SaveFile({
  saving: { busy, writingFile, outcome },
  icon: Icon,
  texts,
  isOffered = true,
  variant,
  className,
  buttonClassName,
  onSave,
}: {
  saving: Saving
  icon: LucideIcon
  texts: { make: string; making: string }
  /** There is something to make a file of. What happened with the last one stays. */
  isOffered?: boolean
  variant?: ComponentProps<typeof Button>['variant']
  className?: string
  buttonClassName?: string
  onSave: () => void
}) {
  return (
    <div className={className}>
      {isOffered && (
        <Button variant={variant} className={buttonClassName} aria-busy={busy} onClick={onSave}>
          {writingFile ? <LoaderCircleIcon aria-hidden="true" className="animate-spin" /> : <Icon aria-hidden="true" />}
          {writingFile ? texts.making : texts.make}
        </Button>
      )}
      <div role="status">
        {outcome?.saved && <Result outcome={outcome} icon={CircleCheckIcon} className="text-success-text" />}
      </div>
      {outcome && !outcome.saved && (
        <Result role="alert" outcome={outcome} icon={TriangleAlertIcon} className="text-destructive-text" />
      )}
    </div>
  )
}

/** The name of the file goes whole to its own line when it doesn't fit. */
function Result({
  outcome: { text, file },
  icon: Icon,
  className,
  ...props
}: ComponentProps<'p'> & { outcome: Outcome; icon: LucideIcon }) {
  return (
    <p className={cn('mt-2 flex max-w-88 gap-2 font-medium', className)} {...props}>
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <span className="min-w-0 wrap-anywhere">
        {text}
        {file && ' '}
        {file && <span className="inline-block max-w-full">{file}</span>}
      </span>
    </p>
  )
}
