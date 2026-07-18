import { getAudioBlob } from './store.ts'

const audio = new Audio()

interface OperationController {
  abort: () => void
}

let activeController: OperationController | null = null
let activeDone: Promise<void> | null = null

function resetAudio() {
  audio.pause()
  audio.removeAttribute('src')
  audio.load()
}

async function run(fn: (signal: AbortSignal) => Promise<void>): Promise<void> {
  activeController?.abort()
  if (activeDone) {
    try {
      await activeDone
    } catch {
      // Swallow previous operation errors; each call starts fresh.
    }
  }

  const controller = new AbortController()
  activeController = controller
  const done = fn(controller.signal).finally(() => {
    if (activeController === controller) {
      activeController = null
    }
  })
  activeDone = done

  try {
    await done
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
    throw e
  }
}

async function playBlob(blobKey: string, signal: AbortSignal): Promise<void> {
  const blob = await getAudioBlob(blobKey)
  if (signal.aborted || !blob) return

  const url = URL.createObjectURL(blob)
  let cleaned = false
  let settle: (() => void) | null = null
  let fail: ((err: Error) => void) | null = null

  const done = new Promise<void>((resolve, reject) => {
    settle = resolve
    fail = reject
  })

  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    signal.removeEventListener('abort', onAbort)
    audio.removeEventListener('ended', onEnded)
    audio.removeEventListener('error', onError)
    URL.revokeObjectURL(url)
    resetAudio()
  }

  const onEnded = () => {
    settle?.()
    cleanup()
  }

  const onError = () => {
    fail?.(new Error('Audio playback error'))
    cleanup()
  }

  const onAbort = () => {
    settle?.()
    cleanup()
  }

  signal.addEventListener('abort', onAbort, { once: true })
  audio.addEventListener('ended', onEnded, { once: true })
  audio.addEventListener('error', onError, { once: true })

  try {
    audio.src = url
    audio.load()
    const playPromise = audio.play()
    try {
      await playPromise
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        cleanup()
        return
      }
      cleanup()
      throw e
    }
    await done
  } finally {
    if (!cleaned) cleanup()
  }
}

export async function play(blobKey: string): Promise<void> {
  await run((signal) => playBlob(blobKey, signal))
}

export async function playSequence(
  blobKeys: string[],
  callbacks: {
    onNoteStart: (index: number) => void
    onDone: () => void
    onStop: () => void
  }
): Promise<void> {
  await run(async (signal) => {
    for (let i = 0; i < blobKeys.length; i++) {
      if (signal.aborted) break
      callbacks.onNoteStart(i)
      await playBlob(blobKeys[i], signal)
      if (signal.aborted) break
    }
    if (signal.aborted) {
      callbacks.onStop()
    } else {
      callbacks.onDone()
    }
  })
}

export async function stop(): Promise<void> {
  activeController?.abort()
  try {
    await activeDone
  } catch {
    // Intentional stops must never reject.
  }
}

export async function pause(): Promise<void> {
  await stop()
}
