import type { Eye } from './OffAxisCamera'
import { OneEuroFilter } from './OneEuroFilter'

export function followOutsideBand(value: number, previous: number, radius: number) {
  const change = value - previous
  return Math.abs(change) <= radius ? previous : value - Math.sign(change) * radius
}

export class EyeStabilizer {
  private readonly horizontal = new OneEuroFilter()
  private readonly vertical = new OneEuroFilter()
  private readonly depth = new OneEuroFilter(0.85, 1.7)
  private target: Eye | undefined
  private priorDepth: number | undefined
  private olderDepth: number | undefined

  reset() {
    this.target = undefined
    this.priorDepth = undefined
    this.olderDepth = undefined
    this.horizontal.reset()
    this.vertical.reset()
    this.depth.reset()
  }

  sample(eye: Readonly<Eye>, seconds: number): Eye {
    const prior = this.priorDepth ?? eye.z
    const older = this.olderDepth ?? prior
    const medianDepth = eye.z + prior + older - Math.min(eye.z, prior, older) - Math.max(eye.z, prior, older)
    this.olderDepth = this.priorDepth
    this.priorDepth = eye.z

    const target = this.target ??= { ...eye }
    target.x = followOutsideBand(eye.x, target.x, 0.024)
    target.y = followOutsideBand(eye.y, target.y, 0.024)
    target.z = followOutsideBand(medianDepth, target.z, Math.max(0.075, target.z * 0.042))
    return {
      x: this.horizontal.filter(target.x, seconds),
      y: this.vertical.filter(target.y, seconds),
      z: this.depth.filter(target.z, seconds),
    }
  }
}
