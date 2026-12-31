import { es } from '@/strings/es'

/** An API failure, identified by the backend's stable error code. */
export class ApiError extends Error {
  readonly code: string
  readonly status: number
  /** What the UI needs to offer a way out, for the few codes that carry it. */
  readonly data: unknown

  constructor(code: string, status: number, data?: unknown) {
    super(`API error ${status}: ${code}`)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.data = data
  }
}

/** The PIN pad of an action was left. Nothing was done, and there is nothing to
 *  say about it. */
export class Cancelled extends Error {}

/** Whether an error is the API's `code`. */
export const isCode = (err: unknown, code: string) => err instanceof ApiError && err.code === code

/** Spanish text for an error code; a generic text for unknown codes. */
export function errorMessage(code: string): string {
  return es.errors[code] ?? es.genericError
}

/** Spanish text for anything a call threw. */
export function errorText(err: unknown): string {
  return errorMessage(err instanceof ApiError ? err.code : 'unknown')
}

/** The current user and manager access, as headers (backend/src/api/auth.rs). */
const ACCESS_HEADERS = { session: 'X-Session', manage: 'X-Manage' } as const
export type AccessKind = keyof typeof ACCESS_HEADERS
/** The refusals that mean that an access isn't valid any more. */
const REFUSED_ACCESS = { manage_locked: 'manage', session_required: 'session' } as const
export type AccessRefusal = keyof typeof REFUSED_ACCESS
/** A manager's PIN, for the request that carries it and no other. */
const MANAGER_PIN_HEADER = 'X-Manager-Pin'

export interface Api {
  get<T>(path: string): Promise<T>
  send<T>(
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    managerPin?: string,
  ): Promise<T>
  /** A file that the backend makes, and records that it did. */
  download(path: string, body?: unknown): Promise<Blob>
  /** What later requests carry. The `api` object stays the same, so a new user
   *  doesn't make every view load its data again. */
  setAccess(kind: AccessKind, token: string | undefined): void
  /** Called whenever a request is refused because what it carried as current
   *  user or manager access isn't valid. */
  onAccessRefused(listener: (code: AccessRefusal) => void): () => void
}

interface Asked {
  method: string
  path: string
  body?: unknown
  managerPin?: string
}

/** HTTP client for the backend. Every request carries the app's token. */
export function createApi(
  baseUrl: string,
  token: string,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Api {
  const access = new Map<AccessKind, string>()
  const refusedListeners = new Set<(code: AccessRefusal) => void>()

  /** Tells who listens, unless that access was replaced since: the new one may
   *  be fine. */
  function accessRefused(code: string, headers: Record<string, string>) {
    if (!(code in REFUSED_ACCESS)) return
    const refusal = code as AccessRefusal
    const kind = REFUSED_ACCESS[refusal]
    if (headers[ACCESS_HEADERS[kind]] !== access.get(kind)) return
    for (const listener of refusedListeners) listener(refusal)
  }

  async function request<T>(asked: Asked): Promise<T> {
    const response = await answerUnlessRefused(asked)
    if (response.status === 204) return undefined as T
    return (await response.json()) as T
  }

  async function answerUnlessRefused({ method, path, body, managerPin }: Asked): Promise<Response> {
    const headers = headersFor({ body, managerPin })
    const sent = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }
    const response = await fetchFn(`${baseUrl}${path}`, sent).catch(() => {
      throw new ApiError('network', 0)
    })
    if (response.ok) return response
    const { code, data } = await refusalIn(response)
    accessRefused(code, headers)
    throw new ApiError(code, response.status, data)
  }

  function headersFor({ body, managerPin }: Pick<Asked, 'body' | 'managerPin'>): Record<string, string> {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
    for (const [kind, value] of access) headers[ACCESS_HEADERS[kind]] = value
    if (managerPin !== undefined) headers[MANAGER_PIN_HEADER] = managerPin
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    return headers
  }

  return {
    get: (path) => request({ method: 'GET', path }),
    send: (method, path, body, managerPin) => request({ method, path, body, managerPin }),
    download: async (path, body) => (await answerUnlessRefused({ method: 'POST', path, body })).blob(),
    setAccess: (kind, value) => {
      if (value === undefined) access.delete(kind)
      else access.set(kind, value)
    },
    onAccessRefused: (listener) => {
      refusedListeners.add(listener)
      return () => refusedListeners.delete(listener)
    },
  }
}

/** The backend's stable error code, or `unknown` if it isn't its own refusal. */
async function refusalIn(response: Response): Promise<{ code: string; data: unknown }> {
  const parsed = (await response.json().catch(() => undefined)) as Refusal | undefined
  const code = parsed?.error?.code
  return { code: typeof code === 'string' ? code : 'unknown', data: parsed?.error?.data }
}

interface Refusal {
  error?: { code?: unknown; data?: unknown }
}
