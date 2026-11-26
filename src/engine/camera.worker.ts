type CameraRequest = import('./CameraProtocol').CameraRequest
type CameraResponse = import('./CameraProtocol').CameraResponse

let detector: import('@mediapipe/tasks-vision').FaceLandmarker | undefined

function send(message: CameraResponse) {
  self.postMessage(message)
}

function reportError(error: unknown) {
  console.warn('Face tracking worker:', error)
  send({ kind: 'error' })
}

async function initialize(bundle: string, wasm: string, model: string) {
  const vision: typeof import('@mediapipe/tasks-vision') = await import(/* @vite-ignore */ bundle)
  const { FaceLandmarker, FilesetResolver } = vision
  const files = await FilesetResolver.forVisionTasks(wasm)
  const options = { baseOptions: { modelAssetPath: model }, runningMode: 'VIDEO', numFaces: 1 } as const
  try {
    detector = await FaceLandmarker.createFromOptions(files, {
      ...options, canvas: new OffscreenCanvas(1, 1), baseOptions: { ...options.baseOptions, delegate: 'GPU' },
    })
  } catch {
    detector = await FaceLandmarker.createFromOptions(files, { ...options, canvas: new OffscreenCanvas(1, 1) })
  }
  send({ kind: 'ready' })
}

self.addEventListener('message', (event: MessageEvent<CameraRequest>) => {
  const message = event.data
  if (message.kind === 'start') {
    void initialize(message.bundle, message.wasm, message.model).catch(reportError)
    return
  }
  const { image, now } = message
  try {
    const landmarks = detector?.detectForVideo(image, now).faceLandmarks[0]
    const left = landmarks?.[468]
    const right = landmarks?.[473]
    send({
      kind: 'frame',
      irises: left && right ? [{ x: left.x, y: left.y }, { x: right.x, y: right.y }] : undefined,
      width: image.width, height: image.height, now,
    })
  } catch (error) {
    reportError(error)
  } finally {
    image.close()
  }
})
