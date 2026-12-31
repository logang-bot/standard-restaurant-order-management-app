import { save } from '@tauri-apps/plugin-dialog'
import { useRef, useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { errorText, type Api } from './api'
import { isDesktopApp } from './backend'
import { downloadFile } from './downloadFile'

/** A file that the backend makes. */
export interface FileToSave {
  /** The one that is suggested, with its ending. */
  name: string
  /** What writes it where the user chose. The one that downloads it is at the
   *  same path with `/download`. */
  route: string
  /** What both need to know about it. */
  body?: object
  texts: {
    /** The title of the system's dialog. */
    choosePlace: string
    /** What that dialog calls these files. */
    kind: string
    /** Before the name of the file. */
    saved: string
    downloaded: string
  }
}

/** What happened with the last file. */
export interface Outcome {
  saved: boolean
  text: string
  /** The name it has, if it was saved. */
  file?: string
}

interface Progress {
  /** From when its place is chosen until it is complete. */
  writingFile: boolean
  outcome?: Outcome
}

export interface Saving extends Progress {
  /** Also while its place is being chosen. */
  busy: boolean
}

const NOT_STARTED: Progress = { writingFile: false }

export const failure = (err: unknown): Outcome => ({ saved: false, text: errorText(err) })

/** Gives a file that the backend makes, one at a time. The desktop app asks where
 *  to save it and has the backend write it there. Anywhere else it is downloaded:
 *  a path would be one of the computer where the backend is. `outcomeOf` is what
 *  to say about an error, if anything. */
export function useSaveFile(outcomeOf: (err: unknown) => Outcome | undefined = failure) {
  const { api } = useConnection()
  const [progress, setProgress] = useState(NOT_STARTED)
  const { busy, run } = useOneAtATime()
  const end = (outcome?: Outcome) => setProgress({ writingFile: false, outcome })
  const make = async (file: FileToSave) => {
    setProgress(NOT_STARTED)
    end(await give(api, file, () => setProgress({ writingFile: true })).catch(outcomeOf))
  }
  const sayWhyNot = async (text: string) => end({ saved: false, text })
  return { ...progress, busy, saveFile: (file: FileToSave) => run(() => make(file)), refuse: (why: string) => run(() => sayWhyNot(why)) }
}

/** Runs nothing while something is running. A ref tells, because state is too
 *  late to stop the second click of a double click. */
function useOneAtATime() {
  const [busy, setBusy] = useState(false)
  const running = useRef(false)

  async function run(work: () => Promise<void>) {
    if (running.current) return
    setBusy((running.current = true))
    await work()
    setBusy((running.current = false))
  }
  return { busy, run }
}

/** `undefined` when no place was chosen. */
async function give(api: Api, file: FileToSave, onStarted: () => void): Promise<Outcome | undefined> {
  if (!isDesktopApp()) return download(api, file, onStarted)
  const path = await choosePlace(file)
  if (!path) return undefined
  onStarted()
  const written = await api.send<{ file: string }>('POST', file.route, { ...file.body, path })
  return { saved: true, text: file.texts.saved, file: written.file }
}

async function download(api: Api, { name, route, body, texts }: FileToSave, onStarted: () => void): Promise<Outcome> {
  onStarted()
  downloadFile(await api.download(`${route}/download`, body), name)
  return { saved: true, text: texts.downloaded, file: name }
}

const choosePlace = ({ name, texts }: FileToSave) =>
  save({
    title: texts.choosePlace,
    defaultPath: name,
    filters: [{ name: texts.kind, extensions: [name.split('.').at(-1)!] }],
  })
