import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import { MathUtils } from 'three'
import type { Eye } from './OffAxisCamera'
import { OneEuroFilter } from './OneEuroFilter'

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
const SCREEN_HEIGHT_CM = 32

export type CameraMode = 'off' | 'starting' | 'searching' | 'live' | 'unavailable'
export interface Calibration {
  ipd: number
  depthGain: number
}

interface Landmark {
  x: number
  y: number
}

export function measureEyes(landmarks: readonly Landmark[], width: number, height: number, ipd: number): Eye | undefined {
  const left = landmarks[468]
  const right = landmarks[473]
  if (!left || !right || width <= 0 || height <= 0) return
  const separation = Math.hypot((left.x - right.x) * width, (left.y - right.y) * height)
  if (separation < 6) return
  const focalLength = width / (2 * Math.tan(Math.PI / 6))
  const distance = focalLength * ipd / separation
  const scale = distance / focalLength * 2 / SCREEN_HEIGHT_CM
  return {
    x: (0.5 - (left.x + right.x) / 2) * width * scale,
    y: (0.5 - (left.y + right.y) / 2) * height * scale,
    z: distance * 2 / SCREEN_HEIGHT_CM,
  }
}

export class HeadTracker {
  private readonly video = document.createElement('video')
  private readonly filters = { x: new OneEuroFilter(), y: new OneEuroFilter(), z: new OneEuroFilter(0.65, 0.8) }
  private stream: MediaStream | undefined
  private landmarker: FaceLandmarker | undefined
  private frame = 0
  private generation = 0
  private previousFrame = -1
  private lastSample = -Infinity
  private lastSeen = -Infinity
  private neutral: Eye | undefined
  private face: Eye | undefined
  private mode: CameraMode = 'off'

  constructor(
    private readonly calibration: Calibration,
    private readonly onMode: (mode: CameraMode) => void,
  ) {
    this.video.muted = true
    this.video.playsInline = true
  }

  get restingDepth(): number | undefined {
    return this.neutral && MathUtils.clamp(this.neutral.z, 1.45, 5.2)
  }

  get eye(): Eye | undefined {
    return this.face
  }

  async start() {
    this.stop()
    this.setMode('starting')
    const generation = this.generation
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } },
      })
      if (generation !== this.generation) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      this.stream = stream
      for (const track of stream.getVideoTracks()) track.addEventListener('ended', this.onEnded, { once: true })
      this.video.srcObject = stream
      await this.video.play()
      if (generation !== this.generation) return

      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
      if (generation !== this.generation) return
      const files = await FilesetResolver.forVisionTasks(WASM)
      if (generation !== this.generation) return
      const options = { baseOptions: { modelAssetPath: MODEL }, runningMode: 'VIDEO', numFaces: 1 } as const
      let landmarker: FaceLandmarker
      try {
        landmarker = await FaceLandmarker.createFromOptions(files, {
          ...options, baseOptions: { ...options.baseOptions, delegate: 'GPU' },
        })
      } catch {
        if (generation !== this.generation) return
        landmarker = await FaceLandmarker.createFromOptions(files, options)
      }
      if (generation !== this.generation) {
        landmarker.close()
        return
      }
      this.landmarker = landmarker
      this.setMode('searching')
      this.frame = requestAnimationFrame(this.sample)
    } catch {
      if (generation === this.generation) this.stop('unavailable')
    }
  }

  recenter() {
    this.neutral = undefined
    this.clearSample()
  }

  stop(mode: CameraMode = 'off') {
    this.generation++
    cancelAnimationFrame(this.frame)
    for (const track of this.stream?.getTracks() ?? []) {
      track.removeEventListener('ended', this.onEnded)
      track.stop()
    }
    this.stream = undefined
    this.video.pause()
    this.video.srcObject = null
    this.landmarker?.close()
    this.landmarker = undefined
    this.previousFrame = -1
    this.lastSample = -Infinity
    this.lastSeen = -Infinity
    this.recenter()
    this.setMode(mode)
  }

  private clearSample() {
    this.face = undefined
    for (const filter of Object.values(this.filters)) filter.reset()
  }

  private readonly onEnded = () => this.stop('unavailable')

  private setMode(mode: CameraMode) {
    if (mode === this.mode) return
    this.mode = mode
    this.onMode(mode)
  }

  private readonly sample = (now: number) => {
    if (!this.landmarker) return
    if (this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        this.video.currentTime !== this.previousFrame && now - this.lastSample >= 1000 / 32) {
      this.previousFrame = this.video.currentTime
      this.lastSample = now
      try {
        const landmarks = this.landmarker.detectForVideo(this.video, now).faceLandmarks[0]
        const raw = landmarks && measureEyes(landmarks, this.video.videoWidth, this.video.videoHeight, this.calibration.ipd)
        if (raw) {
          const seconds = now / 1000
          this.neutral ??= raw
          const gain = this.calibration.depthGain
          this.face = {
            x: this.filters.x.filter(MathUtils.clamp(raw.x - this.neutral.x, -1.35, 1.35), seconds),
            y: this.filters.y.filter(MathUtils.clamp(raw.y - this.neutral.y, -0.85, 0.85), seconds),
            z: this.filters.z.filter(MathUtils.clamp(this.neutral.z + (raw.z - this.neutral.z) * gain, 1.45, 5.2), seconds),
          }
          this.lastSeen = now
          this.setMode('live')
        }
      } catch {
        this.stop('unavailable')
        return
      }
    }
    if (now - this.lastSeen > 400) {
      if (this.face) this.clearSample()
      this.setMode('searching')
    }
    this.frame = requestAnimationFrame(this.sample)
  }
}
