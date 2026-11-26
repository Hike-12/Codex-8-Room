export class OneEuroFilter {
  private previous: { time: number; raw: number; value: number; velocity: number } | undefined

  constructor(
    private readonly minCutoff = 0.9,
    private readonly beta = 1.1,
    private readonly derivativeCutoff = 1,
  ) {}

  reset() {
    this.previous = undefined
  }

  filter(raw: number, seconds: number): number {
    const last = this.previous
    if (!last || seconds - last.time > 0.3) {
      this.previous = { time: seconds, raw, value: raw, velocity: 0 }
      return raw
    }
    const elapsed = seconds - last.time
    if (elapsed <= 0) return last.value

    const velocity = this.smooth((raw - last.raw) / elapsed, last.velocity, elapsed, this.derivativeCutoff)
    const cutoff = this.minCutoff + this.beta * Math.abs(velocity)
    const value = this.smooth(raw, last.value, elapsed, cutoff)
    this.previous = { time: seconds, raw, value, velocity }
    return value
  }

  private smooth(input: number, last: number, elapsed: number, cutoff: number) {
    const weight = 2 * Math.PI * cutoff * elapsed
    return last + (input - last) * weight / (1 + weight)
  }
}
