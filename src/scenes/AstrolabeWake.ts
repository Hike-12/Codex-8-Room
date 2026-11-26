import * as T from 'three'

export function createAstrolabeWake() {
  const group = new T.Group()
  const uniforms = {
    phase: { value: 0 },
    energy: { value: 0 },
    lean: { value: 0 },
    look: { value: new T.Vector2() },
  }
  const material = new T.ShaderMaterial({
    uniforms, side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      uniform float phase, energy, lean;
      uniform vec2 look;
      varying vec2 vOrbit;
      varying float vRibbon;
      void main() {
        vOrbit = position.xy;
        vRibbon = position.z;
        float a = position.x * 6.283185;
        float id = position.z;
        float r = .69 + id*.076 + .042*sin(2.*a + id*1.6 + phase*.5);
        r += (position.y - .5) * (.021 + energy*.044) * (1. + .22*sin(a*3.));
        float lift = .21*sin(a + id*1.07) + .062*cos(a*3. + phase);
        vec3 p = vec3(r*cos(a), r*sin(a) * (.66 + id*.074), lift - .24 + id*.15);
        p.z += lean * .22 + dot(p.xy, look) * .46;
        p.xy += .055 * look * sin(a*2. + phase);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: `
      uniform float phase, energy, lean;
      varying vec2 vOrbit;
      varying float vRibbon;
      void main() {
        float blade = pow(max(0., 1.-abs(vOrbit.y*2.-1.)), 1.8);
        float head = fract(vOrbit.x - phase*.11 + vRibbon*.27);
        float wake = exp(-head*(12. - energy*5.));
        float glints = pow(max(0., cos(vOrbit.x*6.283185*42. + phase)), 12.);
        vec3 color = mix(vec3(.23,.58,.68), vec3(1.,.64,.34), step(1.7,vRibbon));
        float tip = exp(-head*145.);
        float opacity = blade * (.05 + wake * (.45 + energy*.38) + tip*.32 + glints*.105) * (.68 + lean*.32);
        gl_FragColor = vec4(color, opacity);
      }
    `,
  })

  const segments = 144
  for (const [ribbon, tilt] of [-0.64, 0.34, -0.08].entries()) {
    const seeds: number[] = []
    const indices: number[] = []
    for (let i = 0; i <= segments; i++) {
      seeds.push(i / segments, 0, ribbon, i / segments, 1, ribbon)
      if (i === segments) continue
      const vertex = i * 2
      indices.push(vertex, vertex + 1, vertex + 2, vertex + 1, vertex + 3, vertex + 2)
    }
    const geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
    geometry.setIndex(indices)
    const mesh = new T.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.rotation.z = tilt
    mesh.rotation.y = (ribbon - 1) * 0.23
    group.add(mesh)
  }
  return { group, uniforms }
}
