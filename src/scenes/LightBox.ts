import * as T from 'three'
import { box, metal } from './scene'

const DEPTH = 9

export function createLightBox() {
  const room = new T.Group()
  const side = new T.MeshStandardMaterial({ color: '#302822', roughness: 0.89, metalness: 0.12 })
  const floor = new T.MeshStandardMaterial({ color: '#382e25', roughness: 0.74, metalness: 0.26 })
  const ceiling = metal('#211a17', 0.16, 0.92)
  const bevel = metal('#39302a', 0.45, 0.53)
  const black = metal('#14100f', 0.22, 0.91)
  const grid = new T.LineBasicMaterial({ color: '#aa8667', transparent: true, opacity: 0.24 })
  const hairline = new T.LineBasicMaterial({ color: '#c49c7b', transparent: true, opacity: 0.36 })
  const slit = new T.MeshBasicMaterial({ color: '#a98261', toneMapped: false })
  const litSlit = new T.MeshBasicMaterial({ color: '#70523f', toneMapped: false })

  for (const sign of [-1, 1]) {
    const wall = box(room, side, [0.04, 2, DEPTH], [sign * 1.02, 0, -DEPTH / 2])
    wall.receiveShadow = true
    const surface = box(room, sign < 0 ? floor : ceiling, [2, 0.035, DEPTH], [0, sign * 1.018, -DEPTH / 2])
    surface.receiveShadow = true

    for (const y of [-0.975, 0.975]) {
      const chamfer = box(room, bevel, [0.075, 0.051, DEPTH], [sign * 0.985, y, -DEPTH / 2])
      chamfer.rotation.z = sign * Math.sign(y) * Math.PI / 4
      box(room, litSlit, [0.003, 0.003, DEPTH], [sign * 0.961, y * 0.977, -DEPTH / 2])
    }
  }

  box(room, black, [2.05, 2.05, 0.08], [0, 0, -DEPTH])
  for (const z of [-0.22, -1.14, -2.28, -3.58, -5.08, -6.76, -8.7]) {
    const thickness = z > -0.3 ? 0.017 : 0.027
    for (const sign of [-1, 1]) {
      box(room, bevel, [thickness, 1.97, 0.047], [sign * 0.985, 0, z])
      box(room, bevel, [1.98, thickness, 0.047], [0, sign * 0.983, z])
      for (let tick = -4; tick <= 4; tick++) {
        if (tick % 2 === 0) box(room, slit, [0.008, 0.008, 0.023], [sign * 0.973, tick * 0.19, z])
      }
    }
    line(grid, [-0.965, -0.997, z, 0.965, -0.997, z])
    line(grid, [-0.997, -0.965, z, -0.997, 0.965, z, 0.997, -0.965, z, 0.997, 0.965, z])
  }
  for (let i = -6; i <= 6; i++) {
    const x = i * 0.15
    line(i === 0 ? hairline : grid, [x, -0.996, 0, x, -0.996, -DEPTH])
    line(grid, [x, 0.996, 0, x, 0.996, -DEPTH])
  }

  for (const sign of [-1, 1]) {
    box(room, black, [0.016, 2, 0.022], [sign * 0.992, 0, -0.011])
    box(room, black, [2, 0.018, 0.022], [0, sign * 0.991, -0.011])
    for (const y of [-0.965, 0.965]) {
      line(hairline, [
        sign * 0.969, y, 0, sign * 0.924, y, 0,
        sign * 0.969, y, 0, sign * 0.969, y * 0.9, 0,
      ])
    }
  }

  function line(material: T.LineBasicMaterial, positions: number[]) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    room.add(new T.LineSegments(geometry, material))
  }
  return room
}
