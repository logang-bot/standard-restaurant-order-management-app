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

/** Spanish text for an error code; a generic text for unknown codes. */
export function errorMessage(code: string): string {
  return es.errors[code] ?? es.genericError
}

/** Spanish text for anything a call threw. */
export function errorText(err: unknown): string {
  return errorMessage(err instanceof ApiError ? err.code : 'unknown')
}

export interface Api {
  get<T>(path: string): Promise<T>
  send<T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T>
}

/** HTTP client for the backend. Every request carries the access token. */
export function createApi(
  baseUrl: string,
  token: string,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Api {
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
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
      throw new ApiError(code, response.status)
    }
    if (response.status === 204) return undefined as T
    return (await response.json()) as T
  }

  return {
    get: (path) => request('GET', path),
    send: (method, path, body) => request(method, path, body),
  }
}
