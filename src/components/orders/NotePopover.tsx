import { MessageSquarePlusIcon, MessageSquareTextIcon } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { PILL, PILL_ON } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { MAX_NOTE, type BarLine } from '@/lib/draft'
import { searchKey } from '@/lib/text'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

/** The button for a line's note, and where it is written. Only Esc leaves the
 *  note as it was: whatever else closes it, what was written is kept. */
export function NotePopover({ line, onNote }: { line: BarLine; onNote: (note: string) => void }) {
  /** What is being written. Nothing while it is closed. */
  const [note, setNote] = useState<string>()
  const open = note !== undefined
  const trigger = useRef<HTMLButtonElement>(null)
  const content = useRef<HTMLDivElement>(null)
  /** It was closed by pressing something else, which gets the focus. */
  const leftByPress = useRef(false)
  const text = es.orders.bar
  const label = line.note ? text.editNote(line.name) : text.addNote(line.name)

  function save(written = note) {
    if (written !== undefined) onNote(written)
    setNote(undefined)
  }

  // Radix closes it with the click, after the button that was clicked did its
  // work: *Vaciar* or *Editar* would then set aside an order without its note.
  const pressed = useEffectEvent((event: PointerEvent) => {
    const inside = [content, trigger].some((part) => part.current?.contains(event.target as Node))
    if (inside) return
    leftByPress.current = true
    save()
  })
  useEffect(() => {
    if (!open) return
    const listener = (event: PointerEvent) => pressed(event)
    document.addEventListener('pointerdown', listener, true)
    return () => document.removeEventListener('pointerdown', listener, true)
  }, [open])

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) return save()
        leftByPress.current = false
        setNote(line.note)
      }}
    >
      <Popover.Trigger asChild>
        <button
          ref={trigger}
          type="button"
          aria-label={label}
          title={label}
          className={cn(
            'grid h-10 w-9 shrink-0 place-items-center rounded-sm transition-colors hover:bg-bar-button focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
            line.note ? 'text-accent-foreground' : 'text-muted-foreground',
          )}
        >
          {line.note ? (
            <MessageSquareTextIcon aria-hidden="true" className="size-4.5" />
          ) : (
            <MessageSquarePlusIcon aria-hidden="true" className="size-4.5" />
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          ref={content}
          side="top"
          sideOffset={8}
          collisionPadding={8}
          aria-label={text.note(line.name)}
          className="z-50 w-88 max-w-(--radix-popover-content-available-width) rounded-lg border bg-popover p-4 text-popover-foreground shadow-lg duration-200 outline-none animate-in fade-in-0"
          onEscapeKeyDown={(event) => {
            // Or it would close as by any other way, which saves.
            event.preventDefault()
            setNote(undefined)
          }}
          onCloseAutoFocus={(event) => {
            if (leftByPress.current) event.preventDefault()
          }}
        >
          <NoteForm line={line} note={note ?? ''} onChange={setNote} onSave={save} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

const partsOf = (note: string) => note.split(',').map((part) => part.trim()).filter(Boolean)

function NoteForm({
  line,
  note,
  onChange,
  onSave,
}: {
  line: BarLine
  note: string
  onChange: (note: string) => void
  /** Saves what is written, or this instead. */
  onSave: (note?: string) => void
}) {
  const id = useId()
  const text = es.orders.bar
  const parts = partsOf(note)
  const has = (suggestion: string) => parts.some((part) => searchKey(part) === searchKey(suggestion))

  function toggle(suggestion: string) {
    const next = has(suggestion)
      ? parts.filter((part) => searchKey(part) !== searchKey(suggestion))
      : [...parts, suggestion]
    const joined = next.join(', ')
    if (joined.length <= MAX_NOTE) onChange(joined)
  }

  return (
    <>
      <label htmlFor={id} className="mb-2 block font-semibold wrap-anywhere">
        {text.note(line.name)}
      </label>
      <Input
        id={id}
        maxLength={MAX_NOTE}
        placeholder={text.notePlaceholder}
        autoComplete="off"
        spellCheck={false}
        value={note}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onSave()
        }}
      />
      <div className="mt-3 mb-4 flex flex-wrap gap-2">
        {text.noteSuggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            aria-pressed={has(suggestion)}
            className={cn(
              PILL,
              'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
              has(suggestion) && PILL_ON,
            )}
            onClick={() => toggle(suggestion)}
          >
            {suggestion}
          </button>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        {line.note && (
          <Button variant="outline" onClick={() => onSave('')}>
            {text.removeNote}
          </Button>
        )}
        <Button onClick={() => onSave()}>{es.common.save}</Button>
      </div>
    </>
  )
}
