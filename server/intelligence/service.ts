import type { FastifyInstance } from 'fastify'
import type { IntelligenceReport, Snapshot } from '../../shared/intelligence/report'
import { tradingWindow } from '../store/tradingDay'
import type { intelligenceStore } from '../store/intelligence'
import { startScheduler, type SchedulerStatus } from './scheduler'

type Source = ReturnType<typeof intelligenceStore>
const interval = 60_000

function outdated(status: SchedulerStatus, now: Date, snapshot?: Snapshot) {
  if (!snapshot || !status.lastSuccess || status.state === 'failed' || status.state === 'stopped') return true
  const age = now.getTime() - Date.parse(snapshot.asOf)
  return age < 0 || age > 2 * status.intervalMs || tradingWindow(now, '00:00').day !== snapshot.today
}

export function intelligenceService(source: Source, onFailure: () => void, intervalMs = interval) {
  let scheduler: ReturnType<typeof startScheduler> | undefined
  let latest: Snapshot | undefined
  async function run() {
    latest ??= await source.latest()
    latest = await source.check()
  }
  function start() {
    scheduler ??= startScheduler(run, intervalMs, onFailure, source.clock)
  }
  function report(): IntelligenceReport {
    const status: SchedulerStatus = scheduler?.status() ?? { state: 'stopped', intervalMs }
    return { ...status, stale: outdated(status, source.clock(), latest), snapshot: latest }
  }
  return { start, report, stop: async () => { await scheduler?.stop() } }
}

export function registerIntelligence(app: FastifyInstance, source: Source) {
  const failure = () => console.warn('Background intelligence check failed. Will retry automatically.')
  const service = intelligenceService(source, failure)
  app.addHook('onListen', async () => service.start())
  app.addHook('preClose', service.stop)
  // Never run the job on behalf of a browser. A read only returns the last completed report.
  app.get('/api/intelligence', async () => service.report())
}
