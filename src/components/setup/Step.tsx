import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { es } from '@/strings/es'

/** One step of the setup, in a card. Takes the focus when it appears, so give
 *  each step its own `key`. */
export function Step({
  title,
  text,
  number,
  children,
}: {
  title: string
  text?: string
  /** Left out where counting says nothing. */
  number?: number
  children: ReactNode
}) {
  const id = useId()
  const card = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    ;(card.current?.querySelector('input') ?? heading.current)?.focus()
  }, [])
  return (
    <section
      ref={card}
      aria-labelledby={id}
      className="w-full max-w-xl space-y-6 rounded-lg border bg-card p-6 shadow-sm sm:p-8"
    >
      <div className="space-y-2">
        {number && <p className="text-muted-foreground">{es.setup.stepOf(number)}</p>}
        <h2 ref={heading} id={id} tabIndex={-1} className="text-2xl font-bold outline-none">
          {title}
        </h2>
        {text && <p className="measure">{text}</p>}
      </div>
      {children}
    </section>
  )
}

/** The buttons at the end of a step, with *Atrás* apart from the ones that go on. */
export function StepActions({ onBack, children }: { onBack?: () => void; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {onBack && (
        <Button type="button" variant="ghost" className="mr-auto" onClick={onBack}>
          {es.setup.back}
        </Button>
      )}
      {children}
    </div>
  )
}
