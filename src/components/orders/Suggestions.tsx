import { PILL, PILL_ON } from '@/components/ui/pill'
import { cn } from '@/lib/utils'

/** Texts that fill the field above them. */
export function Suggestions({
  texts,
  isOn,
  onPick,
}: {
  texts: readonly string[]
  /** It is in the field already. */
  isOn: (text: string) => boolean
  onPick: (text: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {texts.map((text) => (
        <button
          key={text}
          type="button"
          aria-pressed={isOn(text)}
          className={cn(
            PILL,
            'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
            isOn(text) && PILL_ON,
          )}
          onClick={() => onPick(text)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
