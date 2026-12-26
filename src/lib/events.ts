/**
 * Client side of the live event channel: connects, reports the connection
 * status, reconnects with backoff, and says when data must be reloaded (on
 * `resync` and after every reconnect).
 */

/** The backend accepted a restore, and restarts right after. */
export const RESTORING = 'backups.restoring'

export interface ServerEvent {
  seq: number
  type: string
  data: Record<string, unknown>
}

export type ConnectionStatus = 'connecting' | 'open' | 'closed'

/** Base reconnection delays; the last one repeats. */
export const BACKOFF_MS = [500, 1000, 2000, 4000, 8000, 10_000] as const
export const MAX_BACKOFF_MS = 10_000
const JITTER = 0.2

/** Delay before reconnection attempt `attempt` (0-based), never above 10 s. */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const base = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]!
  const jitter = base * JITTER * (random() * 2 - 1)
  return Math.min(MAX_BACKOFF_MS, Math.max(0, Math.round(base + jitter)))
}

/** The subset of the browser WebSocket the client uses. */
export interface SocketLike {
  onopen: ((ev: Event) => unknown) | null
  onmessage: ((ev: MessageEvent) => unknown) | null
  onclose: ((ev: CloseEvent) => unknown) | null
  onerror: ((ev: Event) => unknown) | null
  close(): void
}

export interface EventClientOptions {
  url: string
  createSocket?: (url: string) => SocketLike
  random?: () => number
}

type Listener<T> = (value: T) => void

export class EventClient {
  private readonly url: string
  private readonly createSocket: (url: string) => SocketLike
  private readonly random: () => number
  private socket: SocketLike | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private attempt = 0
  private hasConnected = false
  private stopped = true
  private currentStatus: ConnectionStatus = 'connecting'
  private readonly eventListeners = new Set<Listener<ServerEvent>>()
  private readonly statusListeners = new Set<Listener<ConnectionStatus>>()
  private readonly reloadListeners = new Set<Listener<void>>()

  constructor(options: EventClientOptions) {
    this.url = options.url
    this.createSocket = options.createSocket ?? ((url) => new WebSocket(url))
    this.random = options.random ?? Math.random
  }

  get status(): ConnectionStatus {
    return this.currentStatus
  }

  start(): void {
    if (!this.stopped) return
    this.stopped = false
    this.connect()
  }

  stop(): void {
    this.stopped = true
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    const socket = this.socket
    this.socket = null
    socket?.close()
  }

  onEvent(listener: Listener<ServerEvent>): () => void {
    this.eventListeners.add(listener)
    return () => this.eventListeners.delete(listener)
  }

  onStatus(listener: Listener<ConnectionStatus>): () => void {
    this.statusListeners.add(listener)
    return () => this.statusListeners.delete(listener)
  }

  /** Fires when shown data may be stale: on `resync` and after a reconnect. */
  onReloadNeeded(listener: Listener<void>): () => void {
    this.reloadListeners.add(listener)
    return () => this.reloadListeners.delete(listener)
  }

  private setStatus(status: ConnectionStatus): void {
    if (status === this.currentStatus) return
    this.currentStatus = status
    for (const listener of this.statusListeners) listener(status)
  }

  private reloadNeeded(): void {
    for (const listener of this.reloadListeners) listener()
  }

  private connect(): void {
    this.timer = null
    const socket = this.createSocket(this.url)
    this.socket = socket

    socket.onopen = () => {
      if (socket !== this.socket) return
      this.attempt = 0
      this.setStatus('open')
      if (this.hasConnected) this.reloadNeeded()
      this.hasConnected = true
    }
    socket.onmessage = (message) => {
      if (socket !== this.socket) return
      let event: ServerEvent
      try {
        event = JSON.parse(String(message.data)) as ServerEvent
      } catch {
        return
      }
      if (event.type === 'resync') this.reloadNeeded()
      for (const listener of this.eventListeners) listener(event)
    }
    socket.onerror = () => {
      // A close event always follows; reconnection happens there.
    }
    socket.onclose = () => {
      if (socket !== this.socket || this.stopped) return
      this.socket = null
      this.setStatus('closed')
      this.scheduleReconnect()
    }
  }

  private scheduleReconnect(): void {
    const delay = backoffDelay(this.attempt, this.random)
    this.attempt += 1
    this.timer = setTimeout(() => this.connect(), delay)
  }
}
