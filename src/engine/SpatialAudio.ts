import type { Eye } from './OffAxisCamera'

export class SpatialAudio {
  private graph: {
    context: AudioContext
    volume: GainNode
    filter: BiquadFilterNode
    pan: StereoPannerNode
    voices: { oscillator: OscillatorNode; frequency: number }[]
  } | undefined
  private previousDepth: number | undefined
  private motion = 0
  private active = false

  async toggle() {
    if (this.active) {
      this.active = false
      const graph = this.graph
      if (graph) graph.volume.gain.setTargetAtTime(0, graph.context.currentTime, 0.045)
      return false
    }

    const graph = this.graph ?? this.create()
    await graph.context.resume()
    if (this.graph !== graph) return false
    this.active = true
    graph.volume.gain.setTargetAtTime(0.13, graph.context.currentTime, 0.18)
    return true
  }

  update(eye: Readonly<Eye>, delta: number) {
    const graph = this.graph
    if (!graph || !this.active) return
    const time = graph.context.currentTime
    const velocity = ((this.previousDepth ?? eye.z) - eye.z) / Math.max(delta, 0.008)
    this.previousDepth = eye.z
    this.motion += (Math.max(-2, Math.min(2, velocity)) - this.motion) * (1 - Math.exp(-delta * 8))
    graph.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, eye.x * 0.66)), time, 0.08)
    graph.filter.frequency.setTargetAtTime(390 + 1850 / eye.z + Math.abs(eye.y) * 160, time, 0.11)
    graph.filter.Q.setTargetAtTime(0.55 + Math.abs(this.motion) * 0.2, time, 0.1)
    for (const { oscillator, frequency } of graph.voices) {
      oscillator.frequency.setTargetAtTime(frequency * (1 + this.motion * 0.003), time, 0.09)
    }
  }

  dispose() {
    const graph = this.graph
    this.graph = undefined
    this.active = false
    if (graph) void graph.context.close().catch(() => undefined)
  }

  private create() {
    const context = new AudioContext()
    const volume = context.createGain()
    const filter = context.createBiquadFilter()
    const pan = context.createStereoPanner()
    volume.gain.value = 0
    filter.type = 'lowpass'
    filter.frequency.value = 900
    filter.connect(pan).connect(volume).connect(context.destination)
    const pitches = [
      { frequency: 55, gain: 0.30, type: 'sine' },
      { frequency: 82.41, gain: 0.14, type: 'triangle' },
      { frequency: 110, gain: 0.11, type: 'sine' },
      { frequency: 220, gain: 0.05, type: 'sine' },
      { frequency: 329.63, gain: 0.025, type: 'sine' },
      { frequency: 554.37, gain: 0.014, type: 'sine' },
    ] as const
    const voices = pitches.map(({ frequency, gain, type }, i) => {
      const oscillator = context.createOscillator()
      const envelope = context.createGain()
      const lfo = context.createOscillator()
      const modulation = context.createGain()
      oscillator.type = type
      oscillator.frequency.value = frequency
      envelope.gain.value = gain
      lfo.frequency.value = 0.065 + i * 0.029
      modulation.gain.value = gain * 0.27
      lfo.connect(modulation).connect(envelope.gain)
      oscillator.connect(envelope).connect(filter)
      lfo.start()
      oscillator.start()
      return { oscillator, frequency }
    })
    this.graph = { context, volume, filter, pan, voices }
    return this.graph
  }
}
