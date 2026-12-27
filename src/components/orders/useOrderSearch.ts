import { useCallback, useEffect, useRef, useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { RELOAD_ON, type Order } from '@/lib/orders'
import { searchKey } from '@/lib/text'

/** After the last character. */
const WAIT_MS = 150

/** Shape of `/api/orders/search` (see backend/src/orders.rs). */
interface Found {
  orders: Order[]
  /** There are more than those. */
  more: boolean
}

export interface OrderSearch {
  /** The last ones there were, until the next answer. `undefined` before the
   *  first one, and when it failed. */
  results: Found | undefined
  /** What was searched to find them. */
  text: string | undefined
  /** Nothing is known about what was typed. */
  failed: boolean
  reload: () => void
  /** Shows an order as it was just saved, if it is among the results. */
  show: (order: Order) => void
}

/** The orders of any day that match what is typed, kept current. */
export function useOrderSearch(query: string): OrderSearch {
  const { api, client, reloadCount } = useConnection()
  const text = searchKey(query) && query.trim()
  /** Without results, it failed. */
  const [answer, setAnswer] = useState<{ text: string; results?: Found }>()
  // The next search doesn't begin with what this one found.
  if (!text && answer) setAnswer(undefined)

  const wanted = useRef('')
  // As in lib/orders.ts: an answer older than the one shown is dropped.
  const sent = useRef(0)
  const shown = useRef(0)

  const ask = useCallback(() => {
    const text = wanted.current
    if (!text) return
    const request = ++sent.current
    const isOld = () => text !== wanted.current || request < shown.current
    api
      .get<Found>(`/api/orders/search?text=${encodeURIComponent(text)}`)
      .then((results) => {
        if (isOld()) return
        shown.current = request
        setAnswer({ text, results })
      })
      .catch(() => {
        // Those of the same text can stay; the header shows the problem.
        if (!isOld()) setAnswer((current) => (current?.text === text && current.results ? current : { text }))
      })
  }, [api])

  useEffect(() => {
    wanted.current = text
    if (!text) return
    const timer = setTimeout(ask, WAIT_MS)
    return () => clearTimeout(timer)
  }, [text, ask])

  useEffect(ask, [ask, reloadCount])

  useEffect(
    () =>
      client.onEvent((event) => {
        if (RELOAD_ON.includes(event.type)) ask()
      }),
    [client, ask],
  )

  const show = useCallback(
    (order: Order) => {
      setAnswer((current) => {
        if (!current?.results) return current
        const orders = current.results.orders.map((other) => (other.id === order.id ? order : other))
        return { ...current, results: { ...current.results, orders } }
      })
      // Any answer on its way is from before.
      shown.current = sent.current + 1
      ask()
    },
    [ask],
  )

  const reload = useCallback(() => {
    // A failure goes away meanwhile, or a second one would look like nothing.
    setAnswer((current) => (current?.results ? current : undefined))
    ask()
  }, [ask])

  return {
    results: answer?.results,
    text: answer?.text,
    failed: !!answer && !answer.results,
    reload,
    show,
  }
}
