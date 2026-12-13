import { lazy, Suspense, useState } from 'react'
import { readPhoto } from '../photoInput'

const WasteCamera = lazy(() => import('./WasteCamera'))

function usePhoto(set: (photo: string) => void) {
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  async function choose(file?: File) {
    if (!file) return
    wait(true)
    warn('')
    try { set(await readPhoto(file)) }
    catch { warn('Could not read the photo. Choose a JPG, PNG or WebP up to 5 MB.') }
    finally { wait(false) }
  }
  return { error, warn, busy, choose }
}

export function WastePhoto({ photo, set, disabled }: {
  photo: string; set: (photo: string) => void; disabled: boolean
}) {
  const [camera, showCamera] = useState(false)
  const { error, warn, busy, choose } = usePhoto(set)
  const supported = typeof navigator.mediaDevices?.getUserMedia === 'function'
  return <div className="waste-photo">
    <label>Waste photo
      <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={disabled || busy}
        onChange={event => void choose(event.target.files?.[0])}/>
    </label>
    {supported && !camera && <button type="button" className="secondary"
      disabled={disabled || busy} onClick={() => { warn(''); showCamera(true) }}>Use camera</button>}
    {camera && <Suspense fallback={<p>Opening camera…</p>}>
      <WasteCamera disabled={disabled} close={() => showCamera(false)}
        capture={image => { set(image); showCamera(false) }}
        fail={() => { showCamera(false); warn('Could not open the camera. Choose a photo instead.') }}/>
    </Suspense>}
    {photo && <img alt="Selected waste evidence" src={photo}/>}
    {error && <p role="alert">{error}</p>}
  </div>
}
