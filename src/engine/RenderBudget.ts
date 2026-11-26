export class RenderBudget {
  private level = 0
  private elapsed = 0
  private frames = 0
  private fastWindows = 0

  get scale() {
    return [1, 0.8, 0.64][this.level] ?? 1
  }

  sample(milliseconds: number) {
    this.elapsed += Math.min(milliseconds, 95)
    this.frames++
    if (this.elapsed < 700) return false

    const mean = this.elapsed / this.frames
    this.elapsed = 0
    this.frames = 0
    this.fastWindows = mean < 18 ? this.fastWindows + 1 : 0
    if (mean > 23 && this.level < 2) {
      this.level++
      return true
    }
    if (this.fastWindows >= 4 && this.level > 0) {
      this.fastWindows = 0
      this.level--
      return true
    }
    return false
  }
}
