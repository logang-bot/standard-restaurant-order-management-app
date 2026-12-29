import { MessageSquarePlusIcon, MessageSquareTextIcon } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useEffect, useEffectEvent, useId, useRef, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_NOTE, type BarLine } from '@/lib/draft'
import { searchKey } from '@/lib/text'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { LINE_BUTTON } from './lineButton'
import { Suggestions } from './Suggestions'

/** Whether the order is next to the dishes, as `order-view` places it. The note
 *  then opens over them, and not over the order. */
const isOrderAtTheSide = () => window.matchMedia?.('(min-width: 80rem)').matches

/** The button for a line's note, and where it is written. Only Esc leaves the
 *  note as it was: whatever else closes it, what was written is kept. */
export function NotePopover({ line, onNote }: { line: BarLine; onNote: (note: string) => void }) {
  /** What is being written. Nothing while it is closed. */
  const [note, setNote] = useState<string>()
  const open = note !== undefined
  const trigger = useRef<HTMLButtonElement>(null)
  const content = useRef<HTMLDivElement>(null)
  /** The line it opened from, so that the note doesn't cover it. */
  const anchor = useRef<HTMLLIElement>(null)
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
        anchor.current = trigger.current?.closest('li') ?? null
        setNote(line.note)
      }}
    >
      <Popover.Anchor virtualRef={anchor as RefObject<HTMLLIElement>} />
      <Popover.Trigger asChild>
        <button
          ref={trigger}
          type="button"
          aria-label={label}
          title={label}
          className={cn(
            LINE_BUTTON,
            'hover:bg-bar-button-hover',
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
          side={isOrderAtTheSide() ? 'left' : 'top'}
          sideOffset={16}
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
      <label htmlFor={id} className="mb-2 block font-medium wrap-anywhere">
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
      <div className="mt-3 mb-4">
        <Suggestions texts={text.noteSuggestions} isOn={has} onPick={toggle} />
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
