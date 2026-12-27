import type { Ticket, TicketLine } from '@/lib/tickets'
import { cn } from '@/lib/utils'

/** Screen readers would read every hyphen. */
const isRule = ({ text }: TicketLine) => /^-+$/.test(text)

/** A ticket as the printer will print it: each line as it comes from the
 *  backend, on a paper as wide as its columns. */
export function TicketPaper({ ticket }: { ticket: Ticket }) {
  return (
    <div className="w-fit bg-paper px-4 py-6 font-mono text-sm leading-normal text-paper-foreground shadow-md">
      <div style={{ width: `${ticket.columns}ch` }}>
        {ticket.lines.map((line, i) => (
          <p
            key={i}
            aria-hidden={isRule(line) || undefined}
            className={cn('min-h-[1lh] whitespace-pre', line.bold && 'font-bold')}
          >
            {line.text}
          </p>
        ))}
      </div>
    </div>
  )
}
