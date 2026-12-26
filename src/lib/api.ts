import { es } from '@/strings/es'

/** An API failure, identified by the backend's stable error code. */
export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(code: string, status: number) {
    super(`API error ${status}: ${code}`)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

/** The PIN pad of an action was left. Nothing was done, and there is nothing to
 *  say about it. */
export class Cancelled extends Error {}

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
  /** What later requests carry. The `api` object stays the same, so a new user
   *  doesn't make every view load its data again. */
  setAccess(kind: AccessKind, token: string | undefined): void
  /** Called whenever a request is refused for lack of manager access. */
  onManageLocked(listener: () => void): () => void
}

/** HTTP client for the backend. Every request carries the app's token. */
export function createApi(
  baseUrl: string,
  token: string,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Api {
  const access = new Map<AccessKind, string>()
  const lockedListeners = new Set<() => void>()

  async function request<T>(
    method: string,
    path: string,
    body?: unknown,
    managerPin?: string,
  ): Promise<T> {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
    for (const [kind, value] of access) headers[ACCESS_HEADERS[kind]] = value
    if (managerPin !== undefined) headers[MANAGER_PIN_HEADER] = managerPin
    if (body !== undefined) headers['Content-Type'] = 'application/json'

    let response: Response
    try {
      response = await fetchFn(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw new ApiError('network', 0)
    }

    if (!response.ok) {
      let code = 'unknown'
      try {
        const parsed = (await response.json()) as { error?: { code?: unknown } }
        if (typeof parsed.error?.code === 'string') code = parsed.error.code
      } catch {
        // not the uniform error body
      }
      if (code === 'manage_locked') for (const listener of lockedListeners) listener()
      throw new ApiError(code, response.status)
    }
    if (response.status === 204) return undefined as T
    return (await response.json()) as T
  }

  return {
    get: (path) => request('GET', path),
    send: (method, path, body, managerPin) => request(method, path, body, managerPin),
    setAccess: (kind, value) => {
      if (value === undefined) access.delete(kind)
      else access.set(kind, value)
    },
    onManageLocked: (listener) => {
      lockedListeners.add(listener)
      return () => lockedListeners.delete(listener)
    },
  }
}
