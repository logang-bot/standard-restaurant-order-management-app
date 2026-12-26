import { useCallback, useEffect, useRef, useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'

/** Shape of `/api/restaurant` (see backend/src/api/restaurant.rs). */
export interface Restaurant {
  /** `null` until one is saved. */
  name: string | null
  /** Whether anything but settings has been entered. */
  hasData: boolean
}

const RESTAURANT_CHANGED = 'restaurant.changed'

/** Loads what the restaurant says about itself and keeps it current. */
export function useRestaurant() {
  const { api, client, reloadCount } = useConnection()
  const [restaurant, setRestaurant] = useState<Restaurant>()
  const [failed, setFailed] = useState(false)
  // As in lib/menu.ts: an answer older than the one shown is dropped.
  const sent = useRef(0)
  const shown = useRef(0)

  const show = useCallback((request: number, next: Restaurant) => {
    if (request < shown.current) return
    shown.current = request
    setRestaurant(next)
    setFailed(false)
  }, [])

  const load = useCallback(() => {
    const request = ++sent.current
    api
      .get<Restaurant>('/api/restaurant')
      .then((next) => show(request, next))
      .catch(() => {
        if (request === sent.current && shown.current === 0) setFailed(true)
      })
  }, [api, show])

  useEffect(load, [load, reloadCount])
  useEffect(
    () =>
      client.onEvent((event) => {
        if (event.type === RESTAURANT_CHANGED) load()
      }),
    [client, load],
  )

  async function saveName(name: string) {
    const request = ++sent.current
    show(request, await api.send<Restaurant>('PUT', '/api/restaurant', { name }))
  }

  return {
    /** `undefined` until the first load. */
    restaurant,
    /** The first load failed, so nothing is known. */
    failed,
    retry: () => {
      setFailed(false)
      load()
    },
    saveName,
  }
}
