import { EmptyState, LoadFailed } from '@/components/manage/parts'
import type { useReservationSearch } from '@/lib/reservations'
import { es } from '@/strings/es'
import { ReservationTable, type RowOptions } from './ReservationTable'

/** What a search found, in place of the day. */
export function SearchResults({ search, ...options }: { search: ReturnType<typeof useReservationSearch> } & RowOptions) {
  const { data, failed, retry, asked, isCurrent } = search
  const text = es.reservations
  if (failed) return <LoadFailed text={text.searchFailed} onRetry={retry} />
  if (!data) return null
  if (data.reservations.length === 0) {
    return isCurrent && <EmptyState title={text.noMatch(asked)} hint={text.noMatchHint} />
  }
  return (
    <>
      <ReservationTable label={text.results} reservations={data.reservations} withDay {...options} />
      {data.more && <p className="text-center text-muted-foreground">{text.more}</p>}
    </>
  )
}
