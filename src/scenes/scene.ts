import * as T from 'three'
import type { Eye } from '../engine/OffAxisCamera'

export const DIORAMAS = [
  { number: '01', title: 'Kinetic Particle Core', label: 'Particles', type: 'Magnetic field', description: '25,000 particles. Drop a GLB to display your own model.' },
  { number: '02', title: 'Brutalist Light-Well', label: 'Light-well', type: 'Recessed architecture', description: 'A concrete shaft cut by a single beam of light.' },
  { number: '03', title: 'Spectral Prism Chamber', label: 'Prism', type: 'Optical study', description: 'Transmitted light through a suspended glass array.' },
  { number: '04', title: 'Zero-G Astrolabe', label: 'Astrolabe', type: 'Orbital instrument', description: 'Lean in to open the rings.' },
] as const

export const PARTICLE_INDEX = 0

export type DioramaIndex = 0 | 1 | 2 | 3
export const DIORAMA_INDICES: readonly DioramaIndex[] = [0, 1, 2, 3]

export interface Frame {
  time: number
  eye: Readonly<Eye>
  cursor: Readonly<T.Vector2>
  boost: number
  energy: number
  lean: number
  pixelRatio: number
}
export interface Diorama {
  group: T.Group
  update: (frame: Frame) => void
}

export function metal(color: T.ColorRepresentation, metalness = 0.72, roughness = 0.33) {
  return new T.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 0.85 })
}

export function box(
  parent: T.Object3D, material: T.Material, size: [number, number, number], position: [number, number, number],
) {
  const mesh = new T.Mesh(new T.BoxGeometry(...size), material)
  mesh.position.set(...position)
  parent.add(mesh)
  return mesh
}

export function disposeObject(root: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>()
  const materials = new Set<T.Material>()
  const textures = new Set<T.Texture>()
  const skeletons = new Set<T.Skeleton>()
  root.traverse(object => {
    if (object instanceof T.DirectionalLight || object instanceof T.SpotLight || object instanceof T.PointLight) object.shadow.dispose()
    if (object instanceof T.InstancedMesh) object.dispose()
    if (object instanceof T.SkinnedMesh) skeletons.add(object.skeleton)
    if (!(object instanceof T.Mesh || object instanceof T.Line || object instanceof T.Points || object instanceof T.Sprite)) return
    if (object.geometry instanceof T.BufferGeometry && !(object instanceof T.Sprite)) geometries.add(object.geometry)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material)
      for (const value of Object.values(material)) {
        if (value instanceof T.Texture) textures.add(value)
        if (value instanceof ImageBitmap) value.close()
      }
    }
  })
  const images = new Set<ImageBitmap>()
  for (const texture of textures) {
    if (texture.image instanceof ImageBitmap) images.add(texture.image)
    texture.dispose()
  }
  for (const image of images) image.close()
  for (const skeleton of skeletons) skeleton.dispose()
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) material.dispose()
  root.removeFromParent()
}
