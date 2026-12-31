import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { ApiError, type Api } from './api'

const NOTHING = {}

interface Loaded<T> {
  answer?: { path: string; data: T }
  /** The last request, if it failed. */
  failed?: { path: string; code: string }
}

/** Loads `path` and loads it again on some events. While another path loads,
 *  the answer of the one before stays. `data` is `undefined` until the first
 *  load. `failed` is only for what has nothing in view: otherwise it stays, and
 *  the header shows the problem. Without a path there is nothing, and the next
 *  one starts from nothing. `refusal` is the code of the last request if it was
 *  refused, also while an answer stays in view. `waiting` is while the answer in
 *  view isn't the one that is wanted. `reload` ends when its answer is shown, or
 *  when there is none. */
export function useAnswer<T>(path: string | undefined, reloadOn: readonly string[]) {
  const { api } = useConnection()
  const [requests] = useState(() => new Requests())
  const [loaded, setLoaded] = useState<Loaded<T>>(NOTHING)
  if (!path && loaded !== NOTHING) setLoaded(NOTHING)
  const load = useCallback(() => ask({ api, requests, setLoaded }, path), [api, requests, path])
  useLoadOn(reloadOn, load)
  const loadWanted = useCallback(() => ask({ api, requests, setLoaded }, requests.wanted), [api, requests])
  const retry = () => {
    setLoaded(({ answer }) => ({ answer }))
    void loadWanted()
  }
  return { ...viewOf(loaded, path), retry, reload: loadWanted }
}

interface Asking<T> {
  api: Api
  requests: Requests
  setLoaded: Dispatch<SetStateAction<Loaded<T>>>
}

async function ask<T>({ api, requests, setLoaded }: Asking<T>, path = '') {
  const request = requests.start(path)
  if (!path) return
  await api.get<T>(path).then(
    (data) => requests.accepts(path, request) && setLoaded({ answer: { path, data } }),
    (err) => requests.isLast(request) && setLoaded(({ answer }) => ({ answer, failed: { path, code: codeOf(err) } })),
  )
}

const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : 'unknown')

/** Decides which answers are shown. As in lib/menu.ts, one that is older than
 *  the one shown is dropped, and so is one that isn't wanted any more. */
class Requests {
  wanted = ''
  private sent = 0
  private shown = 0

  start(path: string): number {
    this.wanted = path
    return ++this.sent
  }

  accepts(path: string, request: number): boolean {
    if (path !== this.wanted || request < this.shown) return false
    this.shown = request
    return true
  }

  isLast(request: number): boolean {
    return request === this.sent
  }
}

const viewOf = <T>({ answer, failed }: Loaded<T>, path = '') => ({
  data: answer?.data,
  /** The one that `data` is the answer of. */
  shown: answer?.path,
  failed: failed?.path === path && answer?.path !== path,
  refusal: failed?.path === path ? failed.code : undefined,
  waiting: path !== '' && answer?.path !== path && failed?.path !== path,
})

/** Calls `load` at first, after a reconnection and on some events. */
function useLoadOn(events: readonly string[], load: () => Promise<void>) {
  const { client, reloadCount } = useConnection()
  useEffect(() => void load(), [load, reloadCount])
  useEffect(
    () => client.onEvent(({ type }) => events.includes(type) && void load()),
    [client, events, load],
  )
}
