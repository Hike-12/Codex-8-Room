import * as T from 'three'
import { createAstrolabeWake } from './AstrolabeWake'
import { box, metal } from './scene'
import type { Diorama } from './scene'

function ring(radius: number, width: number, texture: T.Material) {
  const shape = new T.Shape().absarc(0, 0, radius + width / 2, 0, Math.PI * 2, false)
  const hole = new T.Path().absarc(0, 0, radius - width / 2, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: 0.016, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2, curveSegments: 80,
  })
  geometry.translate(0, 0, -0.008)
  return new T.Mesh(geometry, texture)
}

export function createAstrolabe(): Diorama {
  const group = new T.Group()
  const device = new T.Group()
  const wake = createAstrolabeWake()
  group.add(device, wake.group)
  const lag = new T.Vector2()
  let phase = 0
  let previousTime = 0
  const gold = metal('#d39b61', 0.77, 0.28)
  const bright = metal('#ffd095', 0.67, 0.24)
  const dark = metal('#343a43', 0.74, 0.31)
  const inlay = new T.MeshBasicMaterial({ color: '#ffb76d', toneMapped: false })
  const outer = new T.Group()
  const middle = new T.Group()
  const inner = new T.Group()
  device.add(outer, middle, inner)
  outer.add(ring(0.67, 0.034, dark))
  outer.add(ring(0.687, 0.006, gold))
  outer.add(ring(0.645, 0.006, gold))
  middle.add(ring(0.558, 0.021, gold), ring(0.533, 0.009, dark))
  inner.add(ring(0.438, 0.026, dark), ring(0.453, 0.007, bright), ring(0.396, 0.006, gold))

  const tickGeometry = new T.BoxGeometry(0.003, 0.019, 0.004)
  const ticks = new T.InstancedMesh(tickGeometry, gold, 120)
  const tick = new T.Object3D()
  for (let i = 0; i < ticks.count; i++) {
    const angle = i / ticks.count * Math.PI * 2
    tick.position.set(Math.sin(angle) * 0.664, Math.cos(angle) * 0.664, 0.013)
    tick.rotation.z = -angle
    tick.scale.y = i % 5 === 0 ? 1 : 0.46
    tick.updateMatrix()
    ticks.setMatrixAt(i, tick.matrix)
  }
  outer.add(ticks)

  for (const sign of [-1, 1]) {
    for (const part of [outer, middle, inner]) {
      const radius = part === outer ? 0.664 : part === middle ? 0.558 : 0.437
      const bearing = box(part, gold, [0.071, 0.068, 0.045], [0, sign * radius, 0])
      bearing.rotation.z = sign * 0.16
      box(part, dark, [0.046, 0.045, 0.009], [0, sign * radius, 0.028])
      box(part, inlay, [0.019, 0.004, 0.007], [0, sign * radius, 0.036])
    }
  }

  const plasma = { time: { value: 0 }, charge: { value: 0 } }
  const coreMaterial = new T.ShaderMaterial({
    uniforms: plasma,
    vertexShader: `
      varying vec3 vLocal;
      varying vec3 vNormal;
      varying vec3 vEye;
      void main() {
        vLocal = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 view = modelViewMatrix * vec4(position, 1.);
        vEye = normalize(-view.xyz);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform float time, charge;
      varying vec3 vLocal;
      varying vec3 vNormal;
      varying vec3 vEye;
      void main() {
        vec3 p = vLocal * 9.;
        float fold = sin(p.x*9. + sin(p.z*8. - time*.7)*2.4)
                     * cos(p.y*12. + sin(p.x*7. + time*.47)*2.);
        float veins = pow(1. - abs(fold), 7.);
        float edge = pow(1. - abs(dot(normalize(vNormal), normalize(vEye))), 2.0);
        float cloud = .45 + .55 * sin(p.y*6. + p.z*8. - time*.9);
        vec3 color = mix(vec3(.17,.038,.016), vec3(.99,.40,.12), min(1., veins*.76+edge*.61+cloud*.21));
        color += vec3(.94,.62,.31) * pow(veins, 3.) * (.38 + charge*.85);
        color = mix(color, vec3(.27,.64,.89) * (.54 + veins*.91), edge*charge*.8);
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const core = new T.Mesh(new T.SphereGeometry(0.153, 64, 40), coreMaterial)
  const halo = new T.Mesh(new T.PlaneGeometry(0.96, 0.96), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv; void main(){
      float r=length(vUv-.5)*2.; float a=exp(-r*r*10.)*(1.-smoothstep(.48,1.,r));
      gl_FragColor=vec4(.78,.24,.064,a*.37);
    }`,
  }))
  halo.position.z = -0.06
  const coreRig = new T.Group()
  coreRig.add(core, halo)
  device.add(coreRig)

  const field = new Float32Array(750 * 3)
  for (let i = 0; i < field.length; i += 3) {
    field[i] = (Math.random() - 0.5) * 4.9
    field[i + 1] = (Math.random() - 0.5) * 2.3
    field[i + 2] = -Math.random() * 6.4 + 0.3
  }
  const dust = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(field, 3))
  const dustMaterial = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time; varying float vAlpha;
      void main(){
        vec3 p=position; p.x+=.17*sin(time*.16+p.y*3.); p.y+=.12*cos(time*.22+p.x*4.);
        vec4 v=modelViewMatrix*vec4(p,1.);
        vAlpha=(.2+.74*fract(sin(position.x*985.1)*428.1))*(.52+.48*sin(time*.7+position.z*5.));
        gl_PointSize=clamp(13./-v.z,1.,3.4); gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `varying float vAlpha; void main(){
      float a=1.-smoothstep(.05,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(.95,.64,.38,a*vAlpha*.67);
    }`,
  })
  group.add(new T.Points(dust, dustMaterial))
  const fill = new T.PointLight('#f5a464', 0.72, 4.5, 2)
  fill.position.set(-0.72, 0.56, 0.5)
  group.add(fill)

  return {
    group,
    update({ time, boost, eye, energy, lean }) {
      const elapsed = Math.min(0.05, time - previousTime)
      previousTime = time
      lag.x = T.MathUtils.damp(lag.x, eye.x, 3.6, elapsed)
      lag.y = T.MathUtils.damp(lag.y, eye.y, 3.6, elapsed)
      phase += elapsed * (0.38 + energy * 1.8 + lean * 0.6)

      device.position.set(lag.x * 0.045, 0.065 + lag.y * 0.025, (0.055 + lean * 0.085) * boost)
      outer.rotation.set(0.17 + lag.y * 0.21, -0.32 + lag.x * 0.34, phase * 0.24)
      middle.position.z = -0.05 + lean * 0.26
      middle.rotation.set(0.9 - lean * 0.62 + lag.y * 0.3, 0.62 + Math.sin(phase * 0.74) * 0.42 + lag.x * 0.4, -0.38)
      inner.position.z = (0.105 + lean * 0.19) * boost
      inner.rotation.set(-0.43 - lag.y * 0.35, -0.42 + lag.x * 0.32 + lean * 0.55, phase * 0.61)
      coreRig.position.z = (0.19 + lean * 0.27) * boost
      coreRig.scale.setScalar(1 + lean * 0.18)
      core.rotation.y = phase * 0.85
      fill.intensity = 0.72 + lean * 1.04 + energy * 0.43

      wake.group.position.set(device.position.x, device.position.y, lean * 0.11)
      wake.uniforms.look.value.set(lag.x, lag.y)
      wake.uniforms.phase.value = phase
      wake.uniforms.energy.value = energy
      wake.uniforms.lean.value = lean
      plasma.time.value = phase * 2.3
      plasma.charge.value = lean * 0.68 + energy * 0.32
      dustMaterial.uniforms.time!.value = time
    },
  }
}
