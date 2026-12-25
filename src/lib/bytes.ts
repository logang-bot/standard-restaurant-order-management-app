const KB = 1024
const MB = 1024 * KB

/** A file size as people read it: "40 KB", "1,2 MB". */
export function formatBytes(bytes: number): string {
  const kilobytes = Math.ceil(bytes / KB)
  if (kilobytes < KB) return `${kilobytes} KB`
  return `${(bytes / MB).toFixed(1).replace('.', ',')} MB`
}
