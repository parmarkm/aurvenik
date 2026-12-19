export type SchedulerStatus = {
  state: 'starting' | 'checking' | 'ready' | 'failed' | 'stopped'
  lastSuccess?: string
  nextCheck?: string
  intervalMs: number
}

async function attempt(run: () => Promise<void>, onFailure: () => void) {
  try {
    await run()
    return true
  } catch {
    try {
      await onFailure()
    } catch {
      // A failed warning must not prevent the next check.
    }
    return false
  }
}

function recordResult(status: SchedulerStatus, ok: boolean, now: Date) {
  if (ok) status.lastSuccess = now.toISOString()
  if (status.state === 'stopped') return
  status.state = ok ? 'ready' : 'failed'
  status.nextCheck = new Date(now.getTime() + status.intervalMs).toISOString()
}

export function startScheduler(run: () => Promise<void>, intervalMs: number, onFailure: () => void, clock = () => new Date()) {
  // Node falls back to a one-millisecond delay for overflowing timers.
  if (!Number.isInteger(intervalMs) || intervalMs < 1 || intervalMs > 2_147_483_647) throw new RangeError('Invalid check interval')
  const status: SchedulerStatus = { state: 'starting', intervalMs }
  let timer: NodeJS.Timeout | undefined
  let active: Promise<void>

  function launch() {
    if (status.state === 'stopped') return
    if (status.state !== 'starting') status.state = 'checking'
    delete status.nextCheck
    active = attempt(run, onFailure).then(ok => {
      recordResult(status, ok, clock())
      if (status.state !== 'stopped') timer = setTimeout(launch, intervalMs).unref()
    })
  }

  function stop() {
    clearTimeout(timer)
    status.state = 'stopped'
    delete status.nextCheck
    return active
  }

  launch()
  return { stop, status: () => ({ ...status }) }
}
