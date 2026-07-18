import { useState, useRef, useCallback } from 'react'

export interface RecorderState {
  isRecording: boolean
  elapsedSeconds: number
  error: string
}

function selectMimeType(): string {
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
    return 'audio/webm;codecs=opus'
  }
  if (MediaRecorder.isTypeSupported('audio/webm')) {
    return 'audio/webm'
  }
  return ''
}

export function useRecorder() {
  const [state, setState] = useState<RecorderState>({
    isRecording: false,
    elapsedSeconds: 0,
    error: '',
  })

  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const cleanup = useCallback(() => {
    stopTimer()
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    recorderRef.current = null
    chunksRef.current = []
    setState((s) => ({ ...s, isRecording: false }))
  }, [stopTimer])

  const requestPermission = useCallback(async (): Promise<boolean> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((track) => track.stop())
      setState((s) => ({ ...s, error: '' }))
      return true
    } catch {
      setState((s) => ({ ...s, error: 'Microphone access denied' }))
      return false
    }
  }, [])

  const start = useCallback(async (): Promise<boolean> => {
    const allowed = await requestPermission()
    if (!allowed) return false

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      const mimeType = selectMimeType()
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
      recorderRef.current = recorder
      chunksRef.current = []

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      recorder.onerror = () => {
        setState((s) => ({ ...s, error: 'Recording error' }))
        cleanup()
      }

      recorder.onstop = () => {
        cleanup()
      }

      recorder.start(100)
      setState({ isRecording: true, elapsedSeconds: 0, error: '' })
      timerRef.current = window.setInterval(() => {
        setState((s) => ({ ...s, elapsedSeconds: s.elapsedSeconds + 1 }))
      }, 1000)
      return true
    } catch {
      setState((s) => ({ ...s, error: 'Could not start recording' }))
      cleanup()
      return false
    }
  }, [requestPermission, cleanup])

  const stop = useCallback(async (): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const recorder = recorderRef.current
      if (!recorder) {
        resolve(new Blob([], { type: 'audio/webm' }))
        return
      }

      const currentStream = streamRef.current
      const currentChunks = chunksRef.current

      recorder.onstop = () => {
        if (currentStream) {
          currentStream.getTracks().forEach((track) => track.stop())
        }
        const blob = new Blob(currentChunks, { type: recorder.mimeType })
        cleanup()
        resolve(blob)
      }

      recorder.onerror = () => {
        cleanup()
        reject(new Error('Recording failed'))
      }

      recorder.stop()
    })
  }, [cleanup])

  const cancel = useCallback((): void => {
    const recorder = recorderRef.current
    if (!recorder) return
    recorder.onstop = () => {
      cleanup()
    }
    recorder.stop()
  }, [cleanup])

  return { ...state, requestPermission, start, stop, cancel }
}
