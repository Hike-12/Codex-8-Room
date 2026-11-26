import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createAstrolabe } from '../scenes/Astrolabe'
import { createLightBox } from '../scenes/LightBox'
import { createLightWell } from '../scenes/LightWell'
import { createParticleCore } from '../scenes/ParticleCore'
import { createPrism } from '../scenes/Prism'
import { disposeObject, PARTICLE_INDEX } from '../scenes/scene'
import type { Diorama, DioramaIndex, Frame } from '../scenes/scene'
import { HeadTracker } from './HeadTracker'
import type { Calibration, CameraMode } from './HeadTracker'
import { followOutsideBand } from './EyeStabilizer'
import { OffAxisCamera, REST_EYE } from './OffAxisCamera'
import type { Eye } from './OffAxisCamera'
import { RenderBudget } from './RenderBudget'
import { Recorder } from './Recorder'
import { SpatialAudio } from './SpatialAudio'

const factories = [createParticleCore, createLightWell, createPrism, createAstrolabe] as const
const lighting = ['#e8b39a', '#e0b692', '#b4b8df', '#ffd0a3'] as const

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
  private readonly budget = new RenderBudget()
  private bounds = new DOMRect()
  private maxPixelRatio = 1
  private readonly camera = new OffAxisCamera()
  private readonly scene = new T.Scene()
  private readonly cursor = new T.Vector2()
  private readonly pointer = new T.Vector2()
  private readonly touches = new Map<number, T.Vector2>()
  private pinchSpan: number | undefined
  private readonly tilt = new T.Vector2()
  private readonly fill = new T.HemisphereLight('#beccdf', '#465467', 1.13)
  private readonly key = new T.DirectionalLight('#ffe4c4', 2.6)
  private readonly motionPreferences = matchMedia('(prefers-reduced-motion: reduce)')
  private readonly room = createLightBox()
  private readonly stage = new T.Group()
  private readonly environment: T.WebGLRenderTarget
  private readonly resizeObserver: ResizeObserver
  private readonly frame: Frame = { time: 0, eye: this.eye, cursor: this.cursor, boost: 1, energy: 0, lean: 0, pixelRatio: 1 }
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
    this.renderer.setClearColor('#0c1015')
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.transmissionResolutionScale = 0.65

    const studio = new RoomEnvironment()
    const pmrem = new T.PMREMGenerator(this.renderer)
    this.environment = pmrem.fromScene(studio, 0.025)
    studio.dispose()
    pmrem.dispose()
    this.scene.environment = this.environment.texture
    this.scene.environmentIntensity = 0.37
    this.scene.fog = new T.FogExp2('#0c1015', 0.108)
    this.key.position.set(-1.2, 1.8, 2.4)
    const rim = new T.DirectionalLight('#9fc9f0', 2.25)
    rim.position.set(1.3, -0.4, -2)
    const well = new T.PointLight('#7197b8', 6.4, 16, 2)
    well.position.set(-0.75, 0.72, -3.4)
    const nearFill = new T.PointLight('#a7bbce', 4.1, 10, 2)
    nearFill.position.set(-1.3, 0.82, 0.92)
    this.scene.add(this.fill, this.key, rim, well, nearFill, this.room.group, this.stage)
    this.tracker = new HeadTracker(this.calibration, onCamera)
    if (typeof DeviceOrientationEvent !== 'undefined') {
      const orientation: OrientationPermission = DeviceOrientationEvent
      if (!orientation.requestPermission && matchMedia('(pointer: coarse)').matches) this.subscribeToOrientation()
    }
    this.select(PARTICLE_INDEX)
    this.resizeObserver = new ResizeObserver(this.resize)
    this.resizeObserver.observe(this.host)
    this.resize()
    this.host.addEventListener('pointerdown', this.onTouchStart)
    this.host.addEventListener('pointermove', this.onPointer)
    this.host.addEventListener('pointerup', this.onTouchEnd)
    this.host.addEventListener('pointercancel', this.onTouchEnd)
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
    this.renderer.shadowMap.needsUpdate = true
  }

  async loadModel(file: File) {
    if (!file.name.toLowerCase().endsWith('.glb')) throw new Error('Choose a .glb file.')
    this.select(PARTICLE_INDEX)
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
    this.pinchSpan = undefined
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
    this.host.removeEventListener('pointerdown', this.onTouchStart)
    this.host.removeEventListener('pointermove', this.onPointer)
    this.host.removeEventListener('pointerup', this.onTouchEnd)
    this.host.removeEventListener('pointercancel', this.onTouchEnd)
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
    this.bounds = this.host.getBoundingClientRect()
    const width = this.host.clientWidth || 1
    const height = this.host.clientHeight || 1
    this.aspect = width / height
    this.room.group.scale.x = this.aspect
    this.stage.scale.setScalar(Math.min(1, Math.max(0.37, this.aspect * 1.12)))
    this.maxPixelRatio = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2_250_000 / (width * height)))
    this.updateResolution()
    this.renderer.setSize(width, height, false)
    this.renderer.shadowMap.needsUpdate = true
  }

  private updateResolution() {
    this.frame.pixelRatio = this.maxPixelRatio * this.budget.scale
    this.renderer.setPixelRatio(this.frame.pixelRatio)
  }

  private readonly onTouchStart = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') return
    this.touches.set(event.pointerId, new T.Vector2(event.clientX, event.clientY))
    this.onPointer(event)
  }

  private readonly onTouchEnd = (event: PointerEvent) => {
    if (!this.touches.delete(event.pointerId)) return
    this.pinchSpan = undefined
  }

  private readonly onPointer = (event: PointerEvent) => {
    const bounds = this.bounds
    let { clientX, clientY } = event
    const touch = this.touches.get(event.pointerId)
    if (touch) {
      touch.set(clientX, clientY)
      if (this.touches.size > 1) {
        const points = this.touches.values()
        const first = points.next().value
        const second = points.next().value
        if (first && second) {
          const span = first.distanceTo(second)
          const previous = this.pinchSpan ?? span
          this.pinchSpan = followOutsideBand(span, previous, 3)
          const change = this.pinchSpan - previous
          this.wheelDepth = T.MathUtils.clamp(this.wheelDepth - change / Math.min(bounds.width, bounds.height) * 3.4, 1.55, 5.2)
          clientX = (first.x + second.x) / 2
          clientY = (first.y + second.y) / 2
        }
      }
    }
    this.pointer.set((clientX - bounds.left) / bounds.width * 2 - 1, 1 - (clientY - bounds.top) / bounds.height * 2)
  }

  private readonly onWheel = (event: WheelEvent) => {
    const { deltaX, deltaY, deltaMode } = event
    const pixels = deltaY * (deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : deltaMode === WheelEvent.DOM_DELTA_PAGE ? this.bounds.height : 1)
    if (Math.abs(pixels) < 2 || Math.abs(deltaX) > Math.abs(deltaY)) return
    const step = T.MathUtils.clamp(pixels / 620, -0.34, 0.34)
    this.wheelDepth = T.MathUtils.clamp(this.wheelDepth + step, 1.55, 5.2)
  }

  private readonly onOrientation = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (!this.orientationActive || beta === null || gamma === null) return
    this.orientationOrigin ??= { beta, gamma }
    const x = T.MathUtils.clamp((gamma - this.orientationOrigin.gamma) / 27, -1, 1)
    const y = T.MathUtils.clamp((this.orientationOrigin.beta - beta) / 30, -1, 1)
    const angle = -(screen.orientation?.angle ?? 0) * Math.PI / 180
    const horizontal = x * Math.cos(angle) - y * Math.sin(angle)
    const vertical = x * Math.sin(angle) + y * Math.cos(angle)
    this.tilt.set(
      followOutsideBand(horizontal, this.tilt.x, 0.04),
      followOutsideBand(vertical, this.tilt.y, 0.04),
    )
  }

  private readonly render = (now: number) => {
    const elapsed = this.lastFrame ? now - this.lastFrame : 1000 / 60
    if (!this.recorder.recording && this.budget.sample(elapsed)) this.updateResolution()
    const dt = Math.min(0.15, elapsed / 1000)
    this.lastFrame = now
    const reduced = this.motionPreferences.matches
    this.time += Math.min(dt, 0.05) * (reduced ? 0.18 : 1)
    const response = 1 - Math.exp(-dt * 20)
    this.cursor.lerp(this.pointer, response)
    const tracked = this.tracker.eye
    const x = tracked?.x ?? (this.pointer.x + this.tilt.x) * Math.min(0.9, this.aspect * 0.69)
    const y = tracked?.y ?? (this.pointer.y + this.tilt.y) * 0.59
    const z = tracked?.z ?? this.wheelDepth
    const eyeResponse = tracked ? 1 - Math.exp(-dt * 28) : response
    const dx = (T.MathUtils.clamp(x, -1.4, 1.4) - this.eye.x) * eyeResponse
    const dy = (T.MathUtils.clamp(y, -0.92, 0.92) - this.eye.y) * eyeResponse
    const dz = (z - this.eye.z) * eyeResponse
    this.eye.x += dx
    this.eye.y += dy
    this.eye.z += dz
    this.camera.projectFrom(this.eye, this.aspect)

    const speed = Math.hypot(dx, dy, dz * 0.45) / Math.max(dt, 0.008)
    const rest = tracked ? this.tracker.restingDepth ?? REST_EYE.z : REST_EYE.z
    const lean = T.MathUtils.smoothstep(rest - this.eye.z, 0.06, 0.7)
    const energy = T.MathUtils.smoothstep(speed, 0.09, 3.3)
    this.frame.energy = T.MathUtils.damp(this.frame.energy, reduced ? 0 : energy, energy > this.frame.energy ? 10 : 3, dt)
    this.frame.lean = T.MathUtils.damp(this.frame.lean, lean * (reduced ? 0.17 : 1), 7, dt)
    this.frame.time = this.time
    this.room.update(this.frame)
    this.frame.boost += ((this.boost ? 1.6 : 1) - this.frame.boost) * response
    if (this.exhibit) {
      this.exhibit.group.visible = !this.model
      if (!this.model) this.exhibit.update(this.frame)
    }
    if (this.model) {
      this.model.position.z = 0.13 * this.frame.boost
      this.model.rotation.y = this.eye.x * 0.22
    }
    this.audio.update(this.eye, dt)
    this.onFrame(this.eye)
    this.renderer.render(this.scene, this.camera)
    this.recorder.captureFrame()
    this.frameId = requestAnimationFrame(this.render)
  }
}
