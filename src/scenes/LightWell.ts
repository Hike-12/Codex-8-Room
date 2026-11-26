import * as T from 'three'
import { box } from './scene'
import type { Diorama } from './scene'

export function createLightWell(): Diorama {
  const group = new T.Group()
  const concreteTexture = new T.DataTexture(makeGrain(), 128, 128, T.RGBAFormat)
  concreteTexture.wrapS = concreteTexture.wrapT = T.RepeatWrapping
  concreteTexture.repeat.set(3, 2)
  concreteTexture.magFilter = T.LinearFilter
  concreteTexture.needsUpdate = true
  const concrete = new T.MeshStandardMaterial({
    color: '#77665a', roughness: 0.9, bumpMap: concreteTexture, bumpScale: 0.019,
  })
  const basalt = new T.MeshStandardMaterial({ color: '#2c2724', roughness: 0.97 })
  const edge = new T.MeshBasicMaterial({ color: '#a78360' })
  for (let i = 0; i < 17; i++) {
    const z = -0.48 - i * 0.36
    const y = -0.16 - i * 0.046
    const x = -0.38 + i * 0.036
    const step = box(group, i % 4 === 3 ? basalt : concrete, [0.69, 0.1, 0.41], [x, y, z])
    step.castShadow = step.receiveShadow = true
    box(group, edge, [0.56, 0.003, 0.007], [x, y + 0.052, z + 0.197])
    if (i % 3 === 0) {
      const ledge = box(group, concrete, [0.72, 0.16, 0.72], [i % 2 ? -0.76 : 0.78, y + 0.34, z - 0.29])
      ledge.castShadow = ledge.receiveShadow = true
      const pillar = box(group, basalt, [0.29, 1.44, 0.28], [i % 2 ? 0.64 : -0.77, 0.12, z - 0.7])
      pillar.castShadow = pillar.receiveShadow = true
    }
  }
  const monolith = box(group, concrete, [0.38, 1.5, 0.43], [0.27, 0.19, -3.44])
  monolith.rotation.y = -0.13
  monolith.castShadow = monolith.receiveShadow = true

  const light = new T.DirectionalLight('#ffe0ac', 4.1)
  light.position.set(-1.9, 2.5, -1.1)
  light.target.position.set(0.45, -0.7, -4.6)
  light.castShadow = true
  light.shadow.mapSize.set(1024, 1024)
  Object.assign(light.shadow.camera, { left: -2.4, right: 2.4, top: 3, bottom: -3, near: 0.2, far: 13 })
  light.shadow.bias = -0.00022
  light.shadow.normalBias = 0.014
  group.add(light, light.target)

  const uniforms = { time: { value: 0 }, energy: { value: 0 } }
  const beamMaterial = new T.ShaderMaterial({
    uniforms,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: `
      varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      uniform float time, energy; varying vec2 vUv;
      void main(){
        float edge=pow(max(0.,sin(vUv.x*3.14159)),1.8);
        float along=smoothstep(0.,.16,vUv.y)*(1.-smoothstep(.53,1.,vUv.y));
        float strata=.67+.22*sin(vUv.x*21.+time*.43)+.11*cos(vUv.y*42.-time*.37);
        gl_FragColor=vec4(.89,.56,.32,edge*along*strata*(.26+energy*.22));
      }
    `,
  })
  const shafts: T.Mesh[] = []
  for (let i = 0; i < 3; i++) {
    const beam = new T.Mesh(new T.PlaneGeometry(0.28 + i * 0.14, 2.7), beamMaterial)
    beam.position.set(-0.38 + i * 0.12, 0.18, -1.6 - i * 1.52)
    beam.rotation.set(-0.34, 0.08, 0.57)
    group.add(beam)
    shafts.push(beam)
  }
  return {
    group,
    update({ time, eye, lean, energy }) {
      uniforms.time.value = time
      uniforms.energy.value = energy
      light.target.position.x = 0.45 + eye.x * 0.42
      shafts.forEach((beam, i) => {
        beam.rotation.z = 0.57 + eye.x * 0.21 + lean * (0.16 + i * 0.045)
        beam.rotation.x = -0.34 + eye.y * 0.17
      })
    },
  }
}

function makeGrain() {
  const image = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < image.length; i += 4) {
    const value = Math.floor(115 + Math.random() * 98)
    image.set([value, value, value, 255], i)
  }
  return image
}
