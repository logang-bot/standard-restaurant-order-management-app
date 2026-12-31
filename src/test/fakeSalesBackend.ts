import type { AccessData } from '@/lib/access'
import type { CancelledOrder, CancelledPage } from '@/lib/cancelledOrders'
import type { Sales } from '@/lib/sales'
import { json, refusal } from './fakeBackend'
import { sampleSales } from './fakeSales'

interface Asking {
  headers: Record<string, string>
  access: AccessData
}

type Answer = Response | Promise<Response>

const PAGE = 50
const EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** What the backend would answer about the sales. It adds nothing up: a test says
 *  what each period has. */
export class FakeSales {
  /** By what is asked for: `period=today`. The others have today's sample. */
  readonly of: Record<string, Sales> = {}
  /** The newest first, as the backend gives them. */
  cancelled: CancelledOrder[] = []
  /** For a test that holds some answers. */
  answer: (query: string) => Answer | undefined = () => undefined
  /** The access that a manager's PIN opened. */
  private withPin?: string

  openedBy(token: string | undefined, pin?: string): void {
    this.withPin = pin === undefined ? undefined : token
  }

  read(query: string, asking: Asking): Answer {
    return this.refused(asking) ?? this.answer(query) ?? json(200, this.of[query] ?? sampleSales())
  }

  readCancelled(query: string, asking: Asking): Answer {
    return this.refused(asking) ?? this.answer(query) ?? json(200, this.page(new URLSearchParams(query)))
  }

  /** As if it had been written where it was asked. */
  export(path: string, asking: Asking): Answer {
    return this.refused(asking) ?? json(201, { file: path.split(/[/\\]/).at(-1) })
  }

  download(asking: Asking): Answer {
    return this.refused(asking) ?? new Response('PK', { headers: { 'Content-Type': EXCEL } })
  }

  /** As in the backend, only while the PIN-free mode is on: every test opens
   *  Administrar with the PIN in the usual one. */
  private refused({ headers, access }: Asking): Response | undefined {
    const canRead = !access.pinFree || (this.withPin !== undefined && headers['X-Manage'] === this.withPin)
    return canRead ? undefined : refusal(403, 'pin_required')
  }

  private page(query: URLSearchParams): CancelledPage {
    const before = Number(query.get('before') ?? Infinity)
    const older = this.cancelled.filter((order) => order.id < before)
    return { orders: older.slice(0, PAGE), more: older.length > PAGE }
  }
}
