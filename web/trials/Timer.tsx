import { useEffect, useState } from 'react'

function clock(seconds: number) {
  const pair = (value: number) => String(value).padStart(2, '0')
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pair).join(':')
}

function useTimer() {
  const [saved, elapsed] = useState<number>()
  const [since, start] = useState<number>()
  const [now, tick] = useState(0)
  const running = since !== undefined
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => tick(performance.now()), 250)
    return () => window.clearInterval(id)
  }, [running])
  function toggle() {
    const time = performance.now()
    if (running) elapsed((saved ?? 0) + time - since)
    start(running ? undefined : time)
    tick(time)
  }
  const total = (saved ?? 0) + (running ? now - since : 0)
  return { running, toggle, reset: () => { elapsed(undefined); start(undefined) },
    seconds: running || saved != null ? Math.floor(total / 1000) : undefined }
}

export function Timer({ target }: { target?: number }) {
  const { seconds, toggle, running, reset } = useTimer()
  const reached = !!target && seconds != null && seconds >= target
  return <div className="trial-nav">
    <input type="hidden" name="elapsedSeconds" value={seconds ?? ''}/>
    <output className="trial-timer" role="timer" aria-label="Elapsed time">{clock(seconds ?? 0)}</output>
    <button className="secondary" type="button" onClick={toggle}>
      {running ? 'Pause timer' : seconds == null ? 'Start timer' : 'Resume timer'}
    </button>
    <button className="secondary" type="button" disabled={seconds == null} onClick={reset}>Reset</button>
    {!!target && <span role="status" className={reached ? 'trial-unsaved' : ''}>
      {reached ? 'Check now' : 'Target'} · {clock(target)}
    </span>}
  </div>
}
