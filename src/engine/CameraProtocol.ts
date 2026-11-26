export interface Iris {
  x: number
  y: number
}

export type CameraRequest =
  | { kind: 'start'; bundle: string; wasm: string; model: string }
  | { kind: 'frame'; image: ImageBitmap; now: number }

export type CameraResponse =
  | { kind: 'ready' }
  | { kind: 'error' }
  | { kind: 'frame'; irises: [Iris, Iris] | undefined; width: number; height: number; now: number }
