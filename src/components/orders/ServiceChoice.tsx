import { useId } from 'react'
import { PILL, PILL_ON } from '@/components/ui/pill'
import type { Service } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

/** *Para comer aquí* or *Para llevar*. */
export function ServiceChoice({
  service,
  disabled,
  onChange,
}: {
  service: Service
  disabled: boolean
  onChange: (service: Service) => void
}) {
  const name = useId()
  const text = es.orders.bar
  return (
    <fieldset
      disabled={disabled}
      className="flex min-w-0 gap-1 disabled:pointer-events-none [grid-area:service]"
    >
      <legend className="sr-only">{text.service}</legend>
      {(['dine_in', 'takeaway'] as const).map((option) => (
        <label
          key={option}
          className={cn(
            PILL,
            'flex-1 justify-center px-2 text-center whitespace-nowrap holds-key-focus:outline-3 holds-key-focus:outline-offset-2 holds-key-focus:outline-ring',
            disabled && 'text-muted-foreground',
            option === service && PILL_ON,
          )}
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={option === service}
            onChange={() => onChange(option)}
          />
          {text.services[option]}
        </label>
      ))}
    </fieldset>
  )
}
