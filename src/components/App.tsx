import { useCallback, useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import type { Calibration as Settings, CameraMode } from '../engine/HeadTracker'
import { REST_EYE } from '../engine/OffAxisCamera'
import type { Eye } from '../engine/OffAxisCamera'
import { WindowEngine } from '../engine/WindowEngine'
import { DIORAMA_INDICES, DIORAMAS, PARTICLE_INDEX } from '../scenes/scene'
import type { DioramaIndex } from '../scenes/scene'
import { Calibration } from './Calibration'
import { CameraWelcome } from './CameraWelcome'
import { Icon } from './Icon'
import type { IconName } from './Icon'

const sceneIcons = ['particles', 'steps', 'prism', 'orbit'] as const satisfies readonly IconName[]
const welcomeKey = 'depth-window-camera-welcome'
const statusText: Record<CameraMode, string> = {
  off: 'Cursor parallax', starting: 'Starting camera', searching: 'Looking for face',
  live: 'Cam tracking live', unavailable: 'Cursor parallax',
}

export function App() {
  const stage = useRef<HTMLDivElement>(null)
  const engine = useRef<WindowEngine>(null)
  const eye = useRef<Readonly<Eye>>(REST_EYE)
  const fileInput = useRef<HTMLInputElement>(null)
  const noticeTimer = useRef(0)
  const dragDepth = useRef(0)
  const fileGeneration = useRef(0)
  const calibrationButton = useRef<HTMLButtonElement>(null)
  const cameraButton = useRef<HTMLButtonElement>(null)
  const [welcome, setWelcome] = useState(() => {
    try { return sessionStorage.getItem(welcomeKey) !== 'seen' }
    catch { return true }
  })
  const [active, setActive] = useState<DioramaIndex>(PARTICLE_INDEX)
  const [mode, setMode] = useState<CameraMode>('off')
  const [settings, setSettings] = useState<Settings>({ ipd: 6.3, depthGain: 1 })
  const [boost, setBoost] = useState(false)
  const [audio, setAudio] = useState(false)
  const [audioPending, setAudioPending] = useState(false)
  const [motion, setMotion] = useState(false)
  const [calibration, setCalibration] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [recording, setRecording] = useState(false)
  const [canRecord, setCanRecord] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [model, setModel] = useState<string>()
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState(false)
  const exhibit = DIORAMAS[active]

  const showNotice = useCallback((message: string) => {
    window.clearTimeout(noticeTimer.current)
    setNotice(message)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 4800)
  }, [])

  useEffect(() => {
    if (!stage.current) return
    let windowEngine: WindowEngine
    try {
      windowEngine = new WindowEngine(stage.current, next => {
        setMode(next)
        if (next === 'unavailable') showNotice('Camera unavailable. Cursor control is active.')
      }, nextEye => { eye.current = nextEye })
    } catch {
      setFailed(true)
      return
    }
    engine.current = windowEngine
    setCanRecord(windowEngine.recorder.available)
    setMotion(windowEngine.motionEnabled)
    return () => {
      engine.current = null
      windowEngine.dispose()
      window.clearTimeout(noticeTimer.current)
    }
  }, [showNotice])

  const select = useCallback((index: DioramaIndex) => {
    const current = engine.current
    if (!current) return
    current.select(index)
    setActive(index)
    if (index !== PARTICLE_INDEX) {
      fileGeneration.current++
      setModel(undefined)
    }
  }, [])

  const recenter = useCallback(() => {
    engine.current?.recenter()
    showNotice('View recentered.')
  }, [showNotice])

  const hide = useCallback(() => {
    setCalibration(false)
    setHidden(value => !value)
  }, [])

  const closeCalibration = useCallback(() => {
    setCalibration(false)
    calibrationButton.current?.focus()
  }, [])

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (welcome || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
      if (event.key === 'Escape') {
        if (calibration) closeCalibration()
        else if (hidden) setHidden(false)
        return
      }
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
      switch (event.key.toLowerCase()) {
        case '1': select(0); break
        case '2': select(1); break
        case '3': select(2); break
        case '4': select(3); break
        case 'h': hide(); break
        case 'r': recenter(); break
      }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [calibration, closeCalibration, hide, hidden, recenter, select, welcome])

  const toggleCamera = () => {
    const tracker = engine.current?.tracker
    if (!tracker) return
    if (mode === 'off' || mode === 'unavailable') void tracker.start()
    else tracker.stop()
  }

  const dismissWelcome = () => {
    try { sessionStorage.setItem(welcomeKey, 'seen') }
    catch { /* The dialog still closes if storage is disabled. */ }
    setWelcome(false)
    requestAnimationFrame(() => cameraButton.current?.focus({ preventScroll: true }))
  }

  const toggleAudio = async () => {
    const current = engine.current
    if (!current || audioPending) return
    setAudioPending(true)
    try {
      setAudio(await current.audio.toggle())
    } catch {
      showNotice('Audio is unavailable in this browser.')
    } finally {
      setAudioPending(false)
    }
  }

  const toggleBoost = () => {
    const current = engine.current
    if (!current) return
    current.boost = !current.boost
    setBoost(current.boost)
  }

  const enableMotion = async () => {
    try {
      if (await engine.current?.enableMotion()) {
        setMotion(true)
        showNotice('Tilt control enabled.')
        return
      }
    } catch {
      // The permission may be declined before the device reports an orientation.
    }
    showNotice('Tilt control is unavailable on this device.')
  }

  const updateSettings = (next: Settings) => {
    const current = engine.current
    if (!current) return
    Object.assign(current.calibration, next)
    if (next.ipd !== settings.ipd) current.tracker.recenter()
    setSettings(next)
  }

  const record = async () => {
    const current = engine.current
    if (!current || recording) return
    setRecording(true)
    try {
      await current.recorder.record(current.canvas)
      showNotice('Clip downloaded.')
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Recording failed.')
    } finally {
      setRecording(false)
    }
  }

  const loadModel = async (file: File | undefined) => {
    const current = engine.current
    if (!file || !current) return
    if (!file.name.toLowerCase().endsWith('.glb')) {
      showNotice('Choose a .glb file.')
      return
    }
    const generation = ++fileGeneration.current
    select(PARTICLE_INDEX)
    showNotice('Loading model…')
    try {
      if (await current.loadModel(file) && generation === fileGeneration.current) {
        setModel(file.name)
        showNotice('Model loaded.')
      }
    } catch (error) {
      if (generation === fileGeneration.current) {
        showNotice(error instanceof Error ? error.message : 'Could not open this GLB.')
      }
    }
  }

  const dragEnter = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    dragDepth.current++
    setDragging(true)
  }

  const drop = (event: DragEvent) => {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    void loadModel(event.dataTransfer.files[0])
  }

  const cameraOn = mode !== 'off' && mode !== 'unavailable'

  return <main className="window-shell" onDragEnter={dragEnter} onDragOver={event => {
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }
  }} onDragLeave={() => {
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (!dragDepth.current) setDragging(false)
  }} onDrop={drop}>
    <div className="viewport" ref={stage} />
    {failed && <div className="surface-error"><h2>WebGL 2 is unavailable</h2><p>Open Depth Window in a browser with hardware acceleration enabled.</p></div>}
    <div className="hud" hidden={hidden}>
      <div className="glass-outline" aria-hidden="true"><i /><i /><i /><i /></div>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 36 36" width="34" height="34" fill="none">
            <path d="M4 4h28v28H4zM11 11h14v14H11zM4 4l7 7m21-7-7 7M4 32l7-7m21 7-7-7" stroke="currentColor" strokeWidth="1.1" />
            <circle cx="18" cy="18" r="1.6" fill="currentColor" />
          </svg></span>
          <h1>DEPTH <span>//</span> WINDOW</h1>
        </div>
        <div className="top-controls">
          <button ref={cameraButton} type="button" className={mode === 'live' ? 'camera-button glass live' : 'camera-button glass'}
            onClick={toggleCamera} aria-pressed={cameraOn} aria-label={cameraOn ? 'Disable webcam tracking' : 'Enable webcam tracking'}
            title={cameraOn ? 'Disable webcam tracking' : 'Enable webcam tracking'}>
            <span className="status-dot" /><span className="mode-label">{statusText[mode]}</span><span className="mode-short">{mode === 'live' ? 'Live' : cameraOn ? 'Wait' : 'Cursor'}</span><Icon name="camera" size={15} />
          </button>
          <div className="controls-group glass">
            <button className="icon-control" type="button" onClick={() => void toggleAudio()} aria-label={audio ? 'Mute audio' : 'Enable audio'}
              aria-pressed={audio} disabled={audioPending} title={audio ? 'Mute audio' : 'Enable audio'}><Icon name={audio ? 'sound' : 'mute'} /></button>
            <button className="icon-control" ref={calibrationButton} type="button" onClick={() => setCalibration(value => !value)}
              aria-label="Calibration" aria-expanded={calibration} aria-controls={calibration ? 'calibration' : undefined} title="Calibration"><Icon name="target" /></button>
            <button className="icon-control" type="button" onClick={hide}
              aria-label="Hide HUD" title="Hide HUD (H)"><Icon name="expand" /></button>
          </div>
        </div>
      </header>

      {calibration && <Calibration eye={eye} settings={settings} motion={motion} onSettings={updateSettings}
        onMotion={() => void enableMotion()} onReset={recenter} onClose={closeCalibration} />}

      <section key={active} className="exhibit" aria-label="Current diorama">
        <p className="exhibit-index"><span className="exhibit-dash" />{exhibit.type}</p>
        <h2>{exhibit.title}</h2>
        <p className="exhibit-description">{model ?? exhibit.description}</p>
        {active === PARTICLE_INDEX && <div className="model-actions">
          <button type="button" className="button glass" onClick={() => fileInput.current?.click()}><Icon name="upload" size={14} /> Open GLB</button>
          {model && <button type="button" className="button glass" onClick={() => {
            fileGeneration.current++
            engine.current?.clearModel()
            setModel(undefined)
          }}>Remove model</button>}
        </div>}
      </section>

      <div className="dock glass">
        <nav className="scene-selector" aria-label="Dioramas">
          {DIORAMA_INDICES.map(index => <button type="button" key={index}
            className={`scene-button ${index === active ? 'selected' : ''}`}
            aria-label={`${DIORAMAS[index].number} ${DIORAMAS[index].title}`} aria-pressed={index === active}
            title={`${DIORAMAS[index].title} (${index + 1})`} onClick={() => select(index)}>
            <Icon name={sceneIcons[index]} size={16} /><small>{DIORAMAS[index].number}</small><span>{DIORAMAS[index].label}</span>
          </button>)}
        </nav>
        <div className="dock-tools">
          <button type="button" className={boost ? 'tool-button boosted' : 'tool-button'} aria-label="Popup depth boost"
            aria-pressed={boost} onClick={toggleBoost} title="Popup depth boost">
            <Icon name="layers" size={16} /><span>{boost ? '1.6×' : '1.0×'}</span>
          </button>
          <button type="button" className={recording ? 'tool-button recording' : 'tool-button'} aria-label={recording ? 'Recording clip' : 'Record 5 second WebM clip'}
            onClick={() => void record()} disabled={recording || !canRecord} title="Record 5 second WebM clip">
            <Icon name="record" size={17} /><span>{recording ? 'REC' : '5s'}</span>
          </button>
          <button type="button" className="tool-button" aria-label="Recenter view" onClick={recenter} title="Recenter view (R)"><Icon name="reset" size={17} /></button>
        </div>
      </div>

      <footer className="hints">
        <p>{mode === 'live' ? 'Move your head to look around' : cameraOn ? 'Keep your face in view' : <>
          <span className="pointer-hint">Move to look / scroll to lean</span>
          <span className="touch-hint">Drag to look / pinch out to lean</span>
        </>}</p>
        <p><kbd>1–4</kbd> Dioramas <kbd>R</kbd> Recenter <kbd>H</kbd> Hide</p>
      </footer>
    </div>
    {welcome && !failed && <CameraWelcome camera={cameraButton} onDismiss={dismissWelcome} onStart={() => {
      dismissWelcome()
      toggleCamera()
    }} />}
    <button type="button" className="restore-hud" hidden={!hidden}
      aria-label="Show HUD" title="Show HUD (H)" onClick={() => setHidden(false)}><Icon name="expand" /></button>
    <input ref={fileInput} type="file" accept=".glb,model/gltf-binary" hidden onChange={event => {
      void loadModel(event.currentTarget.files?.[0])
      event.currentTarget.value = ''
    }} />
    {dragging && <div className="drop-overlay"><div className="glass"><Icon name="upload" size={25} /><strong>Drop a GLB</strong></div></div>}
    <output className={`notice glass ${notice && !hidden ? 'visible' : ''}`} role="status">{notice}</output>
  </main>
}
