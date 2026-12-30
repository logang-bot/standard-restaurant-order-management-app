/** Freed any sooner, some browsers give an empty file. */
const READ_MS = 60_000

/** Has the browser download something that is already here. */
export function downloadFile(file: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), READ_MS)
}
