import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Printer } from 'lucide-react'
import './print.css'

type Props = { title: string; landscape?: boolean; children: ReactNode }

function usePrint() {
  const host = useRef<HTMLDivElement>(null)
  const [pending, set] = useState(false)
  const [error, fail] = useState(false)
  useEffect(() => {
    if (!pending || !host.current) return
    const images = [...host.current.querySelectorAll('img')]
    let open = true
    Promise.all([document.fonts.ready, ...images.map(image => image.decode())]).then(() => {
      if (open) window.print()
    }).catch(() => { if (open) fail(true) }).finally(() => { if (open) set(false) })
    return () => { open = false }
  }, [pending])
  return { host, pending, error, print: () => { fail(false); set(true) } }
}

export function Print({ title, landscape, children }: Props) {
  const { host, pending, error, print } = usePrint()
  return <>
    <button className="secondary" type="button" disabled={pending} onClick={print}>
      <Printer size={17}/>{pending ? 'Preparing…' : landscape ? 'Print trial record' : 'Print A4 SOP'}
    </button>
    {error && <p className="workspace-error" role="alert">Could not prepare all images. Check access and retry.</p>}
    {pending && createPortal(<div ref={host} className="trial-print trial-space" data-landscape={landscape}>
      <header>{title}</header>{children}
    </div>, document.body)}
  </>
}
