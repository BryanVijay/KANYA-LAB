const maxBytes = 2 * 1024 * 1024
export const recordingLimitMs = 16_000

export function hasMicrophoneRecorder() {
  return typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined'
}

// Shared by speech recognition and offline voice notes. The caller owns the recording lifetime.
export async function recordMicrophone(signal: AbortSignal, onReady: (finish: () => void) => void): Promise<Blob> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  })
  const stopTracks = () => stream.getTracks().forEach(track => track.stop())
  let recorder: MediaRecorder
  try {
    signal.throwIfAborted()
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type))
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  } catch (error) {
    stopTracks()
    throw error
  }

  return new Promise((resolve, reject) => {
    const chunks: Blob[] = []
    let size = 0
    let settled = false

    function cleanup() {
      settled = true
      signal.removeEventListener('abort', abort)
      stopTracks()
    }

    function fail(error: unknown) {
      if (settled) return
      cleanup()
      if (recorder.state !== 'inactive') recorder.stop()
      reject(error)
    }

    function abort() { fail(signal.reason) }

    function finish() {
      if (recorder.state === 'recording') recorder.stop()
    }

    recorder.ondataavailable = event => {
      if (settled || !event.data.size) return
      size += event.data.size
      if (size > maxBytes) fail(new DOMException('The recording exceeded the size limit.', 'QuotaExceededError'))
      else chunks.push(event.data)
    }

    recorder.onerror = () => fail(new DOMException('Recording stopped unexpectedly.', 'OperationError'))
    recorder.onstop = () => {
      if (settled) return
      cleanup()
      resolve(new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type }))
    }

    signal.addEventListener('abort', abort, { once: true })
    try {
      recorder.start(250)
      onReady(finish)
    } catch (error) {
      fail(error)
    }
  })
}
