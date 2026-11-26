export class Recorder {
  private session: { finish: (download: boolean) => void } | undefined

  get available() {
    return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function'
  }

  record(canvas: HTMLCanvasElement): Promise<void> {
    if (this.session || !this.available) return Promise.reject(new Error('Recording is unavailable.'))
    const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(type =>
      MediaRecorder.isTypeSupported(type),
    )
    if (!mimeType) return Promise.reject(new Error('This browser cannot encode WebM.'))

    return new Promise<void>((resolve, reject) => {
      const stream = canvas.captureStream(60)
      const stopTracks = () => stream.getTracks().forEach(track => track.stop())
      let recorder: MediaRecorder
      try {
        recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 12_000_000 })
      } catch (error) {
        stopTracks()
        reject(error)
        return
      }
      const chunks: Blob[] = []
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
        if (download && chunks.length) {
          const url = URL.createObjectURL(new Blob(chunks, { type: mimeType }))
          const link = document.createElement('a')
          link.href = url
          link.download = 'depth-window.webm'
          link.click()
          window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        }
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
        if (!save) cleanup()
      }
      this.session = { finish }
      timer = window.setTimeout(() => finish(true), 5000)
    })
  }

  dispose() {
    this.session?.finish(false)
  }
}
