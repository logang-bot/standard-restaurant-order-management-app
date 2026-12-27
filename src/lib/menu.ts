import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { Api } from './api'
import type { EventClient } from './events'

/** The eight colours a category can have (backend/src/menu.rs), in the order offered. */
export const CATEGORY_COLORS = [
  'orange',
  'red',
  'mustard',
  'brown',
  'blue',
  'purple',
  'green',
  'pink',
] as const
export type CategoryColor = (typeof CATEGORY_COLORS)[number]

/** Shapes of `/api/menu` (see backend/src/menu.rs). */
export interface Category {
  id: number
  name: string
  color: CategoryColor
  active: boolean
}

export interface MenuItem {
  id: number
  categoryId: number
  name: string
  priceCentavos: number
  description: string
  shortName: string
  popular: boolean
  /** Sold out today. The backend decides what "today" is. */
  soldOut: boolean
  active: boolean
}

/** In display order, hidden entries included. */
export interface Menu {
  businessDay: string
  categories: Category[]
  items: MenuItem[]
}

const RELOAD_ON = ['menu.changed', 'business_day.changed']

export interface MenuValue {
  /** `undefined` until the first load. */
  menu: Menu | undefined
  /** The first load failed, so there is nothing to show. */
  failed: boolean
  retry: () => void
  /** For when the backend says that something in it has just changed. */
  reload: () => void
  /** Saves a change and shows the menu it returns. Gives the ID changed. */
  change: (method: 'POST' | 'PUT' | 'PATCH', path: string, body: unknown) => Promise<number>
}

/** Loads the menu and keeps it current. Used once, by the provider. */
export function useLiveMenu(api: Api, client: EventClient, reloadCount: number): MenuValue {
  const [menu, setMenu] = useState<Menu>()
  const [failed, setFailed] = useState(false)
  // Requests are numbered as they are sent. An answer to one sent before the
  // request whose answer is shown is dropped.
  const sent = useRef(0)
  const shown = useRef(0)

  const show = useCallback((request: number, next: Menu) => {
    if (request < shown.current) return
    shown.current = request
    setMenu(next)
    setFailed(false)
  }, [])

  const load = useCallback(() => {
    const request = ++sent.current
    api
      .get<Menu>('/api/menu')
      .then((next) => show(request, next))
      .catch(() => {
        // With a menu on screen, keeps it; the header shows the problem.
        if (request === sent.current && shown.current === 0) setFailed(true)
      })
  }, [api, show])

  useEffect(load, [load, reloadCount])

  useEffect(
    () =>
      client.onEvent((event) => {
        if (RELOAD_ON.includes(event.type)) load()
      }),
    [client, load],
  )

  const retry = useCallback(() => {
    setFailed(false)
    load()
  }, [load])

  const change = useCallback<MenuValue['change']>(
    async (method, path, body) => {
      const request = ++sent.current
      const changed = await api.send<{ id: number; menu: Menu }>(method, path, body)
      show(request, changed.menu)
      return changed.id
    },
    [api, show],
  )

  return { menu, failed, retry, reload: load, change }
}

export const MenuContext = createContext<MenuValue | null>(null)

export function useMenu(): MenuValue {
  const value = useContext(MenuContext)
  if (!value) throw new Error('useMenu must be used inside MenuProvider')
  return value
}
