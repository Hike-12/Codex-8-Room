import * as T from 'three'
import { box, metal } from './scene'
import type { Diorama } from './scene'

export function createPrism(): Diorama {
  const group = new T.Group()
  const rack = new T.Group()
  group.add(rack)
  const support = metal('#262331', 0.66, 0.58)
  const glass = new T.MeshPhysicalMaterial({
    color: '#e2e5ff', metalness: 0, roughness: 0.087, transmission: 1, ior: 1.48,
    thickness: 0.56, attenuationColor: '#91a3e3', attenuationDistance: 1.6,
    envMapIntensity: 1.65, specularIntensity: 1, dispersion: 0.16, clearcoat: 0.8,
  })
  const outline = new T.LineBasicMaterial({ color: '#d9deff', opacity: 0.46, transparent: true })
  const prisms: T.Group[] = []
  for (let i = 0; i < 3; i++) {
    const mount = new T.Group()
    const shape = new T.Shape()
    shape.moveTo(-0.155, -0.1)
    shape.lineTo(0.17, -0.1)
    shape.lineTo(0.015, 0.19)
    shape.closePath()
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: 0.71 - i * 0.12, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.013, bevelThickness: 0.012,
    })
    geometry.center()
    geometry.rotateX(Math.PI / 2)
    mount.add(new T.Mesh(geometry, glass), new T.LineSegments(new T.EdgesGeometry(geometry, 22), outline))
    mount.position.set((i - 1) * 0.53, 0.07 - i * 0.045, 0.18 - i * 0.57)
    rack.add(mount)
    prisms.push(mount)
    box(group, support, [0.26, 0.021, 0.16], [mount.position.x, -0.66, mount.position.z])
    box(group, support, [0.006, 0.53, 0.006], [mount.position.x, 0.68, mount.position.z])
  }

  const spectrum = ['#e88b87', '#ecba80', '#efde93', '#8bd3b0', '#8eafea', '#b696e7']
  const emitter = new T.Vector3(-1.55, 0.06, -0.11)
  const contact = new T.Vector3(-0.50, 0.06, 0.16)
  addBeam(emitter, contact, '#ffede0', 0.006)
  spectrum.forEach((color, index) => {
    addBeam(contact, new T.Vector3(1.83, -0.29 + index * 0.085, -1.23 - index * 0.094), color, 0.003)
  })
  const violet = new T.PointLight('#a2a9ff', 5.1, 6, 2)
  violet.position.set(0.65, 0.5, 0.8)
  const amber = new T.PointLight('#ffb477', 2.2, 5, 2)
  amber.position.set(-0.82, -0.1, 0.68)
  group.add(violet, amber)
  function addBeam(from: T.Vector3, to: T.Vector3, color: string, width: number) {
    const tint = new T.Color(color)
    const direction = new T.Vector3().subVectors(to, from)
    const material = new T.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.77, toneMapped: false })
    const core = new T.Mesh(new T.CylinderGeometry(width, width, direction.length(), 8), material)
    core.position.copy(from).lerp(to, 0.5)
    core.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize())
    const sheath = new T.Mesh(
      new T.CylinderGeometry(width * 5, width * 5, from.distanceTo(to), 8),
      new T.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.12, depthWrite: false, blending: T.AdditiveBlending }),
    )
    sheath.position.copy(core.position)
    sheath.quaternion.copy(core.quaternion)
    group.add(core, sheath)
  }
  return {
    group,
    update({ time, boost, eye, energy, lean }) {
      rack.position.z = (boost - 1) * 0.18
      violet.intensity = 5.1 + energy * 2.4
      glass.dispersion = 0.10 + lean * 0.22
      prisms.forEach((prism, i) => {
        prism.rotation.set(Math.sin(time * 0.38 + i) * 0.17 + eye.y * 0.23, time * 0.33 + i * 0.65 + eye.x * 0.4, (i - 1) * (0.14 + lean * 0.19))
      })
    },
  }
}
