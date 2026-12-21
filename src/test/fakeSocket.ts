import type { SocketLike } from '@/lib/events'

/** A controllable stand-in for WebSocket in tests. */
export class FakeSocket implements SocketLike {
  static instances: FakeSocket[] = []
  onopen: SocketLike['onopen'] = null
  onmessage: SocketLike['onmessage'] = null
  onclose: SocketLike['onclose'] = null
  onerror: SocketLike['onerror'] = null
  closed = false
  readonly url: string

  constructor(url: string) {
    this.url = url
    FakeSocket.instances.push(this)
  }

  static reset(): void {
    FakeSocket.instances = []
  }

  static latest(): FakeSocket {
    const socket = FakeSocket.instances.at(-1)
    if (!socket) throw new Error('no socket created')
    return socket
  }

  open(): void {
    this.onopen?.(new Event('open'))
  }

  receive(event: { seq: number; type: string; data?: Record<string, unknown> }): void {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify({ data: {}, ...event }) }))
  }

  drop(): void {
    this.onerror?.(new Event('error'))
    this.onclose?.(new CloseEvent('close'))
  }

  close(): void {
    this.closed = true
  }
}
