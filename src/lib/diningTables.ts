import { useConnection } from '@/components/ConnectionProvider'
import { useAnswer } from './answer'

/** Shape of `/api/tables` (see backend/src/dining_tables.rs). */
export interface DiningTable {
  id: number
  name: string
  seats: number
  /** A hidden one isn't offered for reservations. */
  active: boolean
}

/** The backend checks the same limits (backend/src/dining_tables.rs). */
export const MAX_TABLE_NAME = 20
const MAX_SEATS = 50

const PATH = '/api/tables'
const RELOAD_ON = ['tables.changed']

export const validSeats = (text: string) =>
  /^\d+$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= MAX_SEATS

/** Every table, hidden ones included, in the manager's order. Kept current. */
export function useDiningTables() {
  const { api } = useConnection()
  const { data, failed, retry, reload } = useAnswer<{ tables: DiningTable[] }>(PATH, RELOAD_ON)

  /** Saves a change, and ends when it is in the list. Gives the ID changed. */
  async function change(method: 'POST' | 'PATCH', path: string, body: unknown): Promise<number> {
    const { id } = await api.send<{ id: number }>(method, `${PATH}${path}`, body)
    await reload()
    return id
  }

  return { tables: data?.tables, failed, retry, change }
}

export type ChangeTables = ReturnType<typeof useDiningTables>['change']
