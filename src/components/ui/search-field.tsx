import { SearchIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** A field to search in what is below it. Esc and its ✕ leave the search. */
export function SearchField({
  label,
  leaveLabel,
  value,
  className,
  onChange,
  ...props
}: Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  label: string
  /** The ✕. */
  leaveLabel: string
  value: string
  onChange: (value: string) => void
}) {
  /** The focus leaves with the search, as it does with the ✕. */
  function leaveOnEscape(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Escape') return
    onChange('')
    event.currentTarget.blur()
  }

  return (
    <div className={cn('relative', className)}>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-3 my-auto size-5 text-muted-foreground"
      />
      <Input
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        spellCheck={false}
        className={cn('pl-10 text-ellipsis', value && 'pr-10', value.trim() && 'border-primary')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={leaveOnEscape}
        {...props}
      />
      {value && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={leaveLabel}
          title={leaveLabel}
          className="absolute inset-y-0 right-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
          onClick={() => onChange('')}
        >
          <XIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}
