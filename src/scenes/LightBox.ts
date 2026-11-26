import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, metal } from './scene'
import type { Diorama } from './scene'

const DEPTH = 9

export function createLightBox(): Diorama {
  const room = new T.Group()
  const guides = new Map<T.LineBasicMaterial, number[]>()
  const side = stone('#1f242c', 0.93, 0.07)
  const floor = stone('#252b34', 0.85, 0.15)
  const ceiling = stone('#171c24', 0.94, 0.08)
  const bevel = metal('#222a35', 0.32, 0.7)
  const black = stone('#11161d', 0.96, 0.06)
  const grid = new T.LineBasicMaterial({ color: '#748499', transparent: true, opacity: 0.24 })
  const hairline = new T.LineBasicMaterial({ color: '#a0b7c9', transparent: true, opacity: 0.36 })
  const slit = new T.MeshBasicMaterial({ color: '#829db5', toneMapped: false })
  const litSlit = new T.MeshBasicMaterial({ color: '#344c61', toneMapped: false })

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

  box(room, bevel, [0.79, 1.03, 0.045], [0, -0.04, -8.88])
  box(room, black, [0.744, 0.974, 0.05], [0, -0.04, -8.855])
  for (const sign of [-1, 1]) {
    box(room, litSlit, [0.005, 0.77, 0.005], [sign * 0.369, -0.04, -8.82])
  }
  const contact = new T.Mesh(new T.PlaneGeometry(1.99, 5.4), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 vUv; void main(){vec2 p=(vUv-.5)*2.; float falloff=exp(-dot(p,p)*3.8)*(1.-smoothstep(.65,1.,length(p))); gl_FragColor=vec4(.019,.015,.013,falloff*.56);}',
  }))
  contact.rotation.x = -Math.PI / 2
  contact.position.set(0, -0.994, -1.95)
  room.add(contact)

  const scan = { phase: { value: 0 }, level: { value: 0 } }
  const railMaterial = new T.ShaderMaterial({
    uniforms: scan, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
      uniform float phase, level;
      varying vec2 vUv;
      void main() {
        float wave = fract(phase*.34 - vUv.y);
        float tail = exp(-wave*18.) * (1.-smoothstep(.50,.75,wave));
        float profile = 1.-smoothstep(.07,.5,abs(vUv.x-.5));
        float taper = smoothstep(0.,.035,vUv.y)*(1.-smoothstep(.88,1.,vUv.y));
        gl_FragColor = vec4(.33,.66,.88, profile*taper*(.07 + tail*(.28 + level*.63)));
      }
    `,
  })
  for (const side of [-1, 1]) {
    for (const y of [-0.989, 0.989]) {
      const rail = new T.Mesh(new T.PlaneGeometry(0.026, DEPTH - 0.38), railMaterial)
      rail.position.set(side * 0.89, y, -DEPTH / 2)
      rail.rotation.x = y < 0 ? -Math.PI / 2 : Math.PI / 2
      if (y > 0) rail.scale.y = -1
      room.add(rail)
    }
  }
  let previousTime = 0

  function line(material: T.LineBasicMaterial, positions: number[]) {
    const points = guides.get(material)
    if (points) points.push(...positions)
    else guides.set(material, positions)
  }

  for (const [material, positions] of guides) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    room.add(new T.LineSegments(geometry, material))
  }
  batchRoomMeshes(room)
  return {
    group: room,
    update({ time, energy, lean }) {
      scan.phase.value += Math.min(0.05, time - previousTime) * (0.64 + energy * 1.8)
      previousTime = time
      scan.level.value = energy * 0.7 + lean * 0.3
    },
  }
}

function batchRoomMeshes(room: T.Group) {
  const batches = new Map<T.Material, T.Mesh<T.BoxGeometry, T.Material>[]>()
  for (const object of room.children) {
    if (!(object instanceof T.Mesh) || !(object.geometry instanceof T.BoxGeometry) || Array.isArray(object.material)) continue
    const batch = batches.get(object.material)
    if (batch) batch.push(object)
    else batches.set(object.material, [object])
  }
  for (const [material, meshes] of batches) {
    if (meshes.length < 2) continue
    const pieces = meshes.map(mesh => {
      mesh.updateMatrix()
      return mesh.geometry.clone().applyMatrix4(mesh.matrix)
    })
    const geometry = mergeGeometries(pieces)
    for (const piece of pieces) piece.dispose()
    if (!geometry) continue
    const combined = new T.Mesh(geometry, material)
    combined.receiveShadow = meshes.some(mesh => mesh.receiveShadow)
    room.add(combined)
    for (const mesh of meshes) {
      mesh.geometry.dispose()
      mesh.removeFromParent()
    }
  }
}

function stone(color: string, roughness: number, metalness: number) {
  const material = new T.MeshStandardMaterial({ color, roughness, metalness })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStone;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStone = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStone;')
      .replace('#include <color_fragment>', '#include <color_fragment>' + /* glsl */ `
        vec3 p = vStone;
        float grain = fract(sin(dot(floor(p*310.), vec3(13.13,97.1,37.9)))*43758.54);
        float band = sin(p.y*138. + p.x*121. + 1.4*sin(p.z*57.));
        float sweep = .92 + .08*sin(p.z*2.4 + p.y*1.45 + p.x*1.1);
        diffuseColor.rgb *= sweep * (.94 + grain*.095 + band*.023);
      `)
  }
  return material
}
