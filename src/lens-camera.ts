export type CameraStatus = 'starting' | 'active' | 'denied' | 'unavailable' | 'insecure' | 'off'

export interface CameraRequestResult {
  ok: boolean
  status: CameraStatus
  stream: MediaStream | null
  message: string
}

export interface CameraEnvironment {
  isSecureContext: boolean
  mediaDevices?: Pick<MediaDevices, 'getUserMedia'> | null
}

export function stopMediaStream(stream: MediaStream | null | undefined): void {
  if (!stream) return
  for (const track of stream.getTracks()) {
    track.stop()
  }
}

export async function requestRearCamera(
  env: CameraEnvironment = {
    isSecureContext: typeof window !== 'undefined' ? window.isSecureContext : false,
    mediaDevices: typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined,
  },
): Promise<CameraRequestResult> {
  if (!env.isSecureContext) {
    return {
      ok: false,
      status: 'insecure',
      stream: null,
      message:
        'Camera requires HTTPS (or localhost). Switched to Virtual Bench so you can run the lab offline.',
    }
  }

  if (!env.mediaDevices || typeof env.mediaDevices.getUserMedia !== 'function') {
    return {
      ok: false,
      status: 'unavailable',
      stream: null,
      message: 'Camera API unavailable on this browser. Switched to Virtual Bench mode.',
    }
  }

  try {
    let stream: MediaStream
    try {
      stream = await env.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
    } catch (primaryErr) {
      const primaryName = primaryErr instanceof Error ? primaryErr.name : ''
      if (primaryName === 'NotAllowedError' || primaryName === 'PermissionDeniedError') {
        throw primaryErr
      }
      stream = await env.mediaDevices.getUserMedia({ video: true, audio: false })
    }

    return {
      ok: true,
      status: 'active',
      stream,
      message: '',
    }
  } catch (err) {
    const name = err instanceof Error ? err.name : ''
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        ok: false,
        status: 'denied',
        stream: null,
        message:
          'Camera permission was denied. Using Virtual Bench fallback—or allow camera access and tap Retry.',
      }
    }
    return {
      ok: false,
      status: 'unavailable',
      stream: null,
      message: 'Could not open a camera stream on this device. Using Virtual Bench mode.',
    }
  }
}
