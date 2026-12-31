import type { ReactNode } from 'react'
import { CELL, HEAD } from '@/components/manage/table'
import { cn } from '@/lib/utils'
import { INNER_TABLE, NUMBER } from './parts'

export interface BarRow {
  key: string | number
  name: string
  /** Before the name. */
  mark?: ReactNode
  /** How much of the total it is, from 0 to 1. */
  share: number
  /** Under each heading. */
  numbers: string[]
  /** For what adds up everything that isn't listed. */
  isRest?: boolean
}

/** What is compared, each in a row with a bar below its name. */
export function BarTable({ label, headings, rows }: {
  label: string
  /** The one of the names, and one for each number. Without them the title is
   *  enough. */
  headings?: ReactNode[]
  rows: BarRow[]
}) {
  return (
    <table className={INNER_TABLE} aria-label={label}>
      {headings && (
        <thead>
          <tr>
            {headings.map((heading, i) => (
              <th key={i} className={cn(HEAD, i === 0 ? 'w-full' : NUMBER)}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map((row) => (
          <Row key={row.key} row={row} />
        ))}
      </tbody>
    </table>
  )
}

function Row({ row: { name, mark, share, numbers, isRest } }: { row: BarRow }) {
  return (
    <tr className={isRest ? 'text-muted-foreground' : 'font-medium'}>
      <td className={cn(CELL, 'w-full')}>
        <span className="flex items-center gap-2">
          {mark}
          <span className="min-w-0 wrap-anywhere">{name}</span>
        </span>
        <span aria-hidden="true" className="mt-1.5 block h-2 rounded-full bg-muted">
          <span
            data-share
            style={{ width: `${share * 100}%` }}
            className={cn('block h-full rounded-full bg-gold-edge', share > 0 && 'min-w-0.5')}
          />
        </span>
      </td>
      {numbers.map((number, i) => (
        <td key={i} className={cn(CELL, NUMBER, i < numbers.length - 1 && 'font-normal')}>
          {number}
        </td>
      ))}
    </tr>
  )
}
