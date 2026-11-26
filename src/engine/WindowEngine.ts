import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createAstrolabe } from '../scenes/Astrolabe'
import { createLightBox } from '../scenes/LightBox'
import { createLightWell } from '../scenes/LightWell'
import { createParticleCore } from '../scenes/ParticleCore'
import { createPrism } from '../scenes/Prism'
import { disposeObject } from '../scenes/scene'
import type { Diorama, DioramaIndex, Frame } from '../scenes/scene'
import { HeadTracker } from './HeadTracker'
import type { Calibration, CameraMode } from './HeadTracker'
import { OffAxisCamera, REST_EYE } from './OffAxisCamera'
import type { Eye } from './OffAxisCamera'
import { Recorder } from './Recorder'
import { SpatialAudio } from './SpatialAudio'

const factories = [createAstrolabe, createLightWell, createPrism, createParticleCore] as const
const lighting = ['#ffd0a3', '#e0b692', '#b4b8df', '#e8b39a'] as const

type OrientationPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export class WindowEngine {
  readonly eye: Eye = { ...REST_EYE }
  readonly calibration: Calibration = { ipd: 6.3, depthGain: 1 }
  readonly recorder = new Recorder()
  readonly audio = new SpatialAudio()
  readonly tracker: HeadTracker
  readonly canvas: HTMLCanvasElement
  boost = false

  private readonly renderer: T.WebGLRenderer
  private readonly camera = new OffAxisCamera()
  private readonly scene = new T.Scene()
  private readonly cursor = new T.Vector2()
  private readonly pointer = new T.Vector2()
  private readonly tilt = new T.Vector2()
  private readonly fill = new T.HemisphereLight('#e2c6ab', '#575076', 1.05)
  private readonly key = new T.DirectionalLight('#ffe4c4', 2.6)
  private readonly motionPreferences = matchMedia('(prefers-reduced-motion: reduce)')
  private readonly room = createLightBox()
  private readonly stage = new T.Group()
  private readonly environment: T.WebGLRenderTarget
  private readonly resizeObserver: ResizeObserver
  private readonly frame: Frame = { time: 0, eye: this.eye, cursor: this.cursor, boost: 1 }
  private exhibit: Diorama | undefined
  private model: T.Group | undefined
  private index: DioramaIndex | undefined
  private frameId = 0
  private time = 0
  private lastFrame = 0
  private aspect = 1
  private wheelDepth = REST_EYE.z
  private orientationActive = false
  private orientationOrigin: { beta: number; gamma: number } | undefined
  private generation = 0
  private disposed = false

  constructor(
    private readonly host: HTMLElement,
    onCamera: (mode: CameraMode) => void,
    private readonly onFrame: (eye: Readonly<Eye>) => void,
  ) {
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.canvas = this.renderer.domElement
    this.canvas.setAttribute('aria-label', 'Interactive head-tracked three-dimensional diorama')
    this.canvas.setAttribute('role', 'img')
    this.host.append(this.canvas)
    this.renderer.setClearColor('#151414')
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.transmissionResolutionScale = 0.65

    const studio = new RoomEnvironment()
    const pmrem = new T.PMREMGenerator(this.renderer)
    this.environment = pmrem.fromScene(studio, 0.025)
    studio.dispose()
    pmrem.dispose()
    this.scene.environment = this.environment.texture
    this.scene.environmentIntensity = 0.37
    this.scene.fog = new T.FogExp2('#151414', 0.118)
    this.key.position.set(-1.2, 1.8, 2.4)
    const rim = new T.DirectionalLight('#f7a764', 1.8)
    rim.position.set(1.3, -0.4, -2)
    const well = new T.PointLight('#c1bbaf', 5.9, 16, 2)
    well.position.set(-0.75, 0.72, -3.4)
    const nearFill = new T.PointLight('#ccc3b6', 5.4, 10, 2)
    nearFill.position.set(-1.3, 0.82, 0.92)
    this.scene.add(this.fill, this.key, rim, well, nearFill, this.room, this.stage)
    this.tracker = new HeadTracker(this.calibration, onCamera)
    if (typeof DeviceOrientationEvent !== 'undefined') {
      const orientation: OrientationPermission = DeviceOrientationEvent
      if (!orientation.requestPermission && matchMedia('(pointer: coarse)').matches) this.subscribeToOrientation()
    }
    this.select(0)
    this.resizeObserver = new ResizeObserver(this.resize)
    this.resizeObserver.observe(this.host)
    this.resize()
    this.host.addEventListener('pointermove', this.onPointer)
    this.host.addEventListener('pointerleave', this.onLeave)
    this.host.addEventListener('wheel', this.onWheel, { passive: true })
    this.frameId = requestAnimationFrame(this.render)
  }

  select(index: DioramaIndex) {
    if (this.index === index) return
    this.generation++
    this.index = index
    if (this.model) disposeObject(this.model)
    this.model = undefined
    if (this.exhibit) disposeObject(this.exhibit.group)
    this.exhibit = factories[index]()
    this.stage.add(this.exhibit.group)
    this.key.color.set(lighting[index])
  }

  async loadModel(file: File) {
    if (!file.name.toLowerCase().endsWith('.glb')) throw new Error('Choose a .glb file.')
    this.select(3)
    const generation = ++this.generation
    const [{ loadGLB }, buffer] = await Promise.all([
      import('./loadGLB'),
      file.arrayBuffer(),
    ])
    if (generation !== this.generation) return false
    const scene = await loadGLB(buffer)
    if (generation !== this.generation) {
      disposeObject(scene)
      return false
    }
    const bounds = new T.Box3().setFromObject(scene, true)
    const size = bounds.getSize(new T.Vector3())
    const span = Math.max(size.x, size.y, size.z)
    if (!Number.isFinite(span) || span < 1e-9) {
      disposeObject(scene)
      throw new Error('The GLB has no visible geometry.')
    }
    const center = bounds.getCenter(new T.Vector3())
    const pivot = new T.Group()
    pivot.scale.setScalar(1.35 / span)
    const centered = new T.Group()
    centered.position.copy(center).negate()
    centered.add(scene)
    pivot.add(centered)
    pivot.position.y = 0.035
    if (this.model) disposeObject(this.model)
    this.model = pivot
    this.stage.add(this.model)
    return true
  }

  clearModel() {
    this.generation++
    if (this.model) disposeObject(this.model)
    this.model = undefined
  }

  recenter() {
    this.pointer.set(0, 0)
    this.tilt.set(0, 0)
    this.orientationOrigin = undefined
    this.wheelDepth = REST_EYE.z
    this.tracker.recenter()
  }

  get motionEnabled() {
    return this.orientationActive
  }

  async enableMotion() {
    if (typeof DeviceOrientationEvent === 'undefined') return false
    const orientation: OrientationPermission = DeviceOrientationEvent
    if (orientation.requestPermission && await orientation.requestPermission() !== 'granted') return false
    if (this.disposed) return false
    this.subscribeToOrientation()
    return true
  }

  private subscribeToOrientation() {
    this.orientationActive = true
    window.addEventListener('deviceorientation', this.onOrientation)
  }

  dispose() {
    this.disposed = true
    this.generation++
    cancelAnimationFrame(this.frameId)
    this.resizeObserver.disconnect()
    this.host.removeEventListener('pointermove', this.onPointer)
    this.host.removeEventListener('pointerleave', this.onLeave)
    this.host.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('deviceorientation', this.onOrientation)
    this.tracker.stop()
    this.recorder.dispose()
    this.audio.dispose()
    disposeObject(this.scene)
    this.environment.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.canvas.remove()
  }

  private readonly resize = () => {
    const width = this.host.clientWidth || 1
    const height = this.host.clientHeight || 1
    this.aspect = width / height
    this.room.scale.x = this.aspect
    this.stage.scale.setScalar(Math.min(1, Math.max(0.37, this.aspect * 1.12)))
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(3_650_000 / (width * height))))
    this.renderer.setSize(width, height)
  }

  private readonly onPointer = (event: PointerEvent) => {
    const bounds = this.host.getBoundingClientRect()
    this.pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2)
  }

  private readonly onLeave = () => this.pointer.set(0, 0)

  private readonly onWheel = (event: WheelEvent) => {
    this.wheelDepth = T.MathUtils.clamp(this.wheelDepth + Math.sign(event.deltaY) * 0.17, 1.55, 5.2)
  }

  private readonly onOrientation = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (!this.orientationActive || beta === null || gamma === null) return
    this.orientationOrigin ??= { beta, gamma }
    const x = T.MathUtils.clamp((gamma - this.orientationOrigin.gamma) / 27, -1, 1)
    const y = T.MathUtils.clamp((this.orientationOrigin.beta - beta) / 30, -1, 1)
    const angle = -(screen.orientation?.angle ?? 0) * Math.PI / 180
    this.tilt.set(x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle))
  }

  private readonly render = (now: number) => {
    const dt = this.lastFrame ? Math.min(0.05, (now - this.lastFrame) / 1000) : 1 / 60
    this.lastFrame = now
    const reduced = this.motionPreferences.matches
    this.time += dt * (reduced ? 0.18 : 1)
    const response = 1 - Math.exp(-dt * 13)
    this.cursor.lerp(this.pointer, response)
    const tracked = this.tracker.eye
    const x = tracked?.x ?? (this.pointer.x + this.tilt.x) * Math.min(0.9, this.aspect * 0.69)
    const y = tracked?.y ?? (this.pointer.y + this.tilt.y) * 0.59
    const z = tracked?.z ?? this.wheelDepth
    const eyeResponse = tracked ? 1 - Math.exp(-dt * 28) : response
    this.eye.x += (T.MathUtils.clamp(x, -1.4, 1.4) - this.eye.x) * eyeResponse
    this.eye.y += (T.MathUtils.clamp(y, -0.92, 0.92) - this.eye.y) * eyeResponse
    this.eye.z += (z - this.eye.z) * eyeResponse
    this.camera.projectFrom(this.eye, this.aspect)

    this.frame.time = this.time
    this.frame.boost += ((this.boost ? 1.6 : 1) - this.frame.boost) * response
    if (this.exhibit) {
      this.exhibit.group.visible = !this.model
      if (!this.model) this.exhibit.update(this.frame)
    }
    if (this.model) {
      this.model.position.z = 0.13 * this.frame.boost
      this.model.rotation.y = Math.sin(this.time * 0.32) * 0.22
    }
    this.audio.update(this.eye, dt)
    this.onFrame(this.eye)
    this.renderer.render(this.scene, this.camera)
    this.recorder.captureFrame()
    this.frameId = requestAnimationFrame(this.render)
  }
}
