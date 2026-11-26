import * as T from 'three'
import { metal } from './scene'
import type { Diorama } from './scene'

const PARTICLES = 25_000

export function createParticleCore(): Diorama {
  const group = new T.Group()
  const cloud = new T.Group()
  group.add(cloud)
  const seeds = new Float32Array(PARTICLES * 3)
  for (let i = 0; i < seeds.length; i += 3) {
    seeds[i] = Math.random()
    seeds[i + 1] = Math.random()
    seeds[i + 2] = Math.random()
  }
  const uniforms = {
    time: { value: 0 },
    eye: { value: new T.Vector3() },
    cursor: { value: new T.Vector2() },
    energy: { value: 0 },
    density: { value: 1 },
  }
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: `
      uniform float time, density, energy;
      uniform vec3 eye; uniform vec2 cursor;
      varying float vSeed, vHeat;
      vec3 curl(vec3 p, float t) {
        return vec3(cos(p.y+t)*0.7 - sin(p.z-t),
                    cos(p.z+t)*0.7 - sin(p.x-t),
                    cos(p.x+t)*0.7 - sin(p.y-t));
      }
      void main() {
        vSeed = position.z;
        float t = time*.24;
        float a = position.x*6.283185 + t*(.26+vSeed*.3);
        float b = position.y*6.283185;
        float r = .47 + .145*cos(b) + .036*sin(a*7.);
        vec3 p = vec3(r*cos(a), r*sin(a), .16*sin(b)+.11*sin(a*3.+t));
        p += curl(p*6.,t)*.065 + curl(p*19.,-t*.8)*.027;
        vec2 magnet = cursor*.34 + eye.xy*.22;
        vec2 direction = p.xy - magnet;
        float field = exp(-dot(direction,direction)*6.);
        p.xy += vec2(-direction.y,direction.x)*field*(.48 + energy*.56);
        p.z += field*(.11 + clamp(3.2-eye.z,-2.,2.)*.11);
        p.y += .065;
        vHeat = field*.57 + vSeed*.49 + energy*.16;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_PointSize = clamp((2.0 + vSeed*5.) / -mv.z, .65, 3.)*density;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vSeed, vHeat;
      void main() {
        float point = 1.-smoothstep(.06,.5,length(gl_PointCoord-.5));
        vec3 color = mix(vec3(.37,.25,.31),vec3(1.,.68,.44),vHeat);
        gl_FragColor = vec4(color, point*(.12+.32*vSeed));
      }
    `,
  })
  const geometry = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(seeds, 3))
  const points = new T.Points(geometry, material)
  points.frustumCulled = false
  cloud.add(points)
  const pedestal = new T.Mesh(new T.CylinderGeometry(0.52, 0.58, 0.062, 64), metal('#4b342b', 0.72, 0.44))
  pedestal.position.set(0, -0.75, -0.46)
  group.add(pedestal)
  return {
    group,
    update({ time, eye, cursor, boost, energy, pixelRatio }) {
      uniforms.time.value = time
      uniforms.density.value = pixelRatio
      uniforms.energy.value = energy
      uniforms.eye.value.set(eye.x, eye.y, eye.z)
      uniforms.cursor.value.set(cursor.x, cursor.y)
      cloud.rotation.y = Math.sin(time * 0.18) * 0.5
      cloud.rotation.x = -0.19 + Math.sin(time * 0.29) * 0.14
      cloud.position.z = 0.14 * boost
    },
  }
}
