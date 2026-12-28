/** For something that is sent to be saved once, however many times it is sent.
 *  16 random bytes. `crypto.randomUUID` needs a secure context, which not every
 *  webview gives the app. */
export function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
