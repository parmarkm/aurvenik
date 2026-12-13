import { useEffect, useRef, useState } from 'react'
import { normalizePhoto } from '../photoInput'

function useCamera(video: React.RefObject<HTMLVideoElement | null>, fail: () => void) {
  const failure = useRef(fail)
  useEffect(() => {
    let active = true
    let stream: MediaStream | undefined
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(source => {
      if (!active) { source.getTracks().forEach(track => track.stop()); return }
      stream = source
      if (video.current) video.current.srcObject = source
    }).catch(() => { if (active) failure.current() })
    return () => { active = false; stream?.getTracks().forEach(track => track.stop()) }
  }, [video])
}

export default function WasteCamera({ capture, close, fail, disabled }: {
  capture: (photo: string) => void; close: () => void; fail: () => void; disabled: boolean
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, warn] = useState('')
  useCamera(video, fail)
  function takePhoto() {
    const image = video.current
    if (!image?.videoWidth) return warn('Wait for the camera preview.')
    try { capture(normalizePhoto(image, image.videoWidth, image.videoHeight)) }
    catch { warn('Could not capture the photo. Choose a file instead.') }
  }
  return <>
    <video ref={video} autoPlay playsInline muted aria-label="Camera preview"/>
    <button type="button" className="secondary" disabled={disabled} onClick={takePhoto}>Capture photo</button>
    <button type="button" className="secondary" onClick={close}>Close camera</button>
    {error && <p role="alert">{error}</p>}
  </>
}
