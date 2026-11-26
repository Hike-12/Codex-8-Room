import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { Icon } from './Icon'

interface Props {
  camera: RefObject<HTMLButtonElement | null>
  onStart: () => void
  onDismiss: () => void
}

export function CameraWelcome({ camera, onStart, onDismiss }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const element = dialog.current
    const button = camera.current
    if (!element || !button) return
    element.showModal()
    const align = () => {
      const anchor = button.getBoundingClientRect()
      const center = (anchor.left + anchor.right) / 2
      const width = element.offsetWidth
      const left = Math.max(12, Math.min(window.innerWidth - width - 12, center - width * 0.64))
      element.style.left = `${left}px`
      element.style.top = `${anchor.bottom + 22}px`
      element.style.setProperty('--camera-arrow', `${center - left}px`)
    }
    align()
    window.addEventListener('resize', align)
    return () => {
      window.removeEventListener('resize', align)
      element.close()
    }
  }, [camera])

  return <dialog ref={dialog} className="camera-welcome glass" aria-labelledby="camera-welcome-title"
    aria-describedby="camera-welcome-help" onCancel={event => {
      event.preventDefault()
      onDismiss()
    }}>
    <div className="camera-welcome-arrow" aria-hidden="true" />
    <Icon name="camera" size={22} />
    <h2 id="camera-welcome-title">Try head tracking</h2>
    <p id="camera-welcome-help">Start the camera, then move your head from side to side or lean in. The camera feed stays on your device.</p>
    <div className="welcome-actions">
      <button type="button" className="welcome-start button" onClick={onStart} autoFocus>Start camera</button>
      <button type="button" className="welcome-skip button" onClick={onDismiss}>Skip for now</button>
    </div>
  </dialog>
}
