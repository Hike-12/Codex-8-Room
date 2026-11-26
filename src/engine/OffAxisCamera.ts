import { PerspectiveCamera } from 'three'

export interface Eye {
  x: number
  y: number
  z: number
}

export const REST_EYE: Readonly<Eye> = { x: 0, y: 0, z: 3.2 }

export class OffAxisCamera extends PerspectiveCamera {
  constructor() {
    super(50, 1, 0.06, 36)
  }

  projectFrom(eye: Readonly<Eye>, aspect: number) {
    this.aspect = aspect
    this.position.set(eye.x, eye.y, eye.z)
    this.updateMatrixWorld()
    // Kooima's screen basis is the world basis: the glass spans [-aspect, aspect] × [-1, 1].
    const scale = this.near / eye.z
    this.projectionMatrix.makePerspective(
      (-aspect - eye.x) * scale,
      (aspect - eye.x) * scale,
      (1 - eye.y) * scale,
      (-1 - eye.y) * scale,
      this.near,
      this.far,
    )
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert()
  }
}
