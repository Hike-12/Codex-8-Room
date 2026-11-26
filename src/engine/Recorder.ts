export class Recorder {
  private session: { finish: (download: boolean) => void; draw: () => void } | undefined

  get recording() {
    return this.session !== undefined
  }

  get available() {
    return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function'
      && this.format() !== undefined
  }

  record(source: HTMLCanvasElement): Promise<void> {
    const mimeType = this.format()
    if (this.session || !this.available || !mimeType) return Promise.reject(new Error('WebM recording is unavailable.'))

    // Copy the just-rendered frame before WebGL can discard its drawing buffer.
    const capture = document.createElement('canvas')
    const scale = Math.min(1, 1920 / Math.max(source.width, source.height))
    capture.width = Math.max(2, Math.round(source.width * scale / 2) * 2)
    capture.height = Math.max(2, Math.round(source.height * scale / 2) * 2)
    const context = capture.getContext('2d', { alpha: false })
    if (!context) return Promise.reject(new Error('Could not create the recording canvas.'))
    const draw = () => context.drawImage(source, 0, 0, capture.width, capture.height)

    return new Promise<void>((resolve, reject) => {
      const stream = capture.captureStream(60)
      const stopTracks = () => stream.getTracks().forEach(track => track.stop())
      let recorder: MediaRecorder
      try {
        recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 10_000_000 })
      } catch (error) {
        stopTracks()
        reject(error)
        return
      }
      const chunks: Blob[] = []
      let frames = 0
      let download = true
      let timer = 0
      const cleanup = () => {
        window.clearTimeout(timer)
        stopTracks()
        this.session = undefined
      }
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => {
        cleanup()
        if (!download) {
          resolve()
          return
        }
        const clip = new Blob(chunks, { type: mimeType })
        if (frames < 2 || clip.size < 512) {
          reject(new Error('No video frames were captured. Keep the window visible while recording.'))
          return
        }
        const url = URL.createObjectURL(clip)
        const link = document.createElement('a')
        link.href = url
        link.download = 'depth-window.webm'
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        resolve()
      }
      recorder.onerror = () => {
        download = false
        cleanup()
        reject(new Error('Canvas capture stopped.'))
      }

      try {
        recorder.start()
      } catch (error) {
        cleanup()
        reject(error)
        return
      }
      const finish = (save: boolean) => {
        download = save
        if (recorder.state !== 'inactive') recorder.stop()
        if (!save) {
          window.clearTimeout(timer)
          stopTracks()
        }
      }
      this.session = { finish, draw: () => { draw(); frames++ } }
      timer = window.setTimeout(() => finish(true), 5000)
    })
  }

  captureFrame() {
    this.session?.draw()
  }

  dispose() {
    this.session?.finish(false)
  }

  private format() {
    if (typeof MediaRecorder === 'undefined') return
    return ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type))
  }
}
