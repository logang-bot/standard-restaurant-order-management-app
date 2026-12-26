import { Button } from '@/components/ui/button'
import { es } from '@/strings/es'
import { Step } from './Step'

/** The first choice, before any data is entered. */
export function StartStep({ onFresh, onRestore }: { onFresh: () => void; onRestore: () => void }) {
  const text = es.setup
  return (
    <Step title={text.startTitle} text={text.startText}>
      <div className="grid gap-3">
        <Choice title={text.fresh} hint={text.freshHint} onClick={onFresh} />
        <Choice title={text.restore} hint={text.restoreHint} onClick={onRestore} />
      </div>
    </Step>
  )
}

function Choice({ title, hint, onClick }: { title: string; hint: string; onClick: () => void }) {
  return (
    <Button
      variant="outline"
      className="h-auto min-h-24 w-full flex-col items-start justify-center gap-1 px-6 py-4 text-left whitespace-normal"
      onClick={onClick}
    >
      <span className="text-lg">{title}</span>
      <span className="font-normal text-muted-foreground">{hint}</span>
    </Button>
  )
}
