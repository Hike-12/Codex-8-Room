import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { Calibration as Settings } from '../engine/HeadTracker'
import type { Eye } from '../engine/OffAxisCamera'
import { Icon } from './Icon'

interface Props {
  settings: Settings
  eye: RefObject<Readonly<Eye>>
  motion: boolean
  onSettings: (settings: Settings) => void
  onMotion: () => void
  onReset: () => void
  onClose: () => void
}

export function Calibration({ settings, eye, motion, onSettings, onMotion, onReset, onClose }: Props) {
  const vector = useRef<SVGLineElement>(null)
  const center = useRef<SVGCircleElement>(null)
  const coordinates = useRef<HTMLOutputElement>(null)

  useEffect(() => {
    const refresh = () => {
      const point = eye.current
      const x = String(138 + point.x * 51)
      const y = String(41 - point.y * 38)
      vector.current?.setAttribute('x2', x)
      vector.current?.setAttribute('y2', y)
      center.current?.setAttribute('cx', x)
      center.current?.setAttribute('cy', y)
      if (coordinates.current) coordinates.current.textContent =
        `X ${point.x.toFixed(2)}   Y ${point.y.toFixed(2)}   Z ${point.z.toFixed(2)}`
    }
    refresh()
    const timer = window.setInterval(refresh, 50)
    return () => window.clearInterval(timer)
  }, [eye])

  return <section className="calibration glass" aria-label="Tracking calibration" id="calibration">
    <header className="flex items-center justify-between">
      <h2>Calibration</h2>
      <button className="icon-control" type="button" onClick={onClose} aria-label="Close calibration"><Icon name="close" /></button>
    </header>
    <div className="reticle">
      <svg viewBox="0 0 276 82" aria-hidden="true">
        <path d="M36 41h204M138 8v66M89 19h98v44H89zM110 27h56v28h-56z" />
        <line ref={vector} x1="138" y1="41" x2="138" y2="41" />
        <circle ref={center} cx="138" cy="41" r="3" />
      </svg>
      <output ref={coordinates} aria-label="Eye coordinates" />
    </div>
    <label className="slider">
      <span>Interpupillary distance <output>{(settings.ipd * 10).toFixed(0)} mm</output></span>
      <input type="range" min="4.8" max="8" step="0.1" value={settings.ipd}
        onChange={event => onSettings({ ...settings, ipd: event.currentTarget.valueAsNumber })} />
    </label>
    <label className="slider">
      <span>Depth gain <output>{settings.depthGain.toFixed(1)}×</output></span>
      <input type="range" min="0.4" max="2" step="0.1" value={settings.depthGain}
        onChange={event => onSettings({ ...settings, depthGain: event.currentTarget.valueAsNumber })} />
    </label>
    <p>Sit comfortably, look at the center, then recenter. Camera frames stay on this device.</p>
    <div className="calibration-actions">
      <button type="button" className="button" onClick={onReset}><Icon name="reset" /> Recenter</button>
      <button type="button" className="button" onClick={onMotion} disabled={motion}>{motion ? 'Motion enabled' : 'Enable tilt'}</button>
    </div>
  </section>
}
