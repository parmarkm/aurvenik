import type { Signal } from './signals'

export type Snapshot = {
  today: string
  asOf: string
  products: number
  materials: number
  signals: Signal[]
}

export type IntelligenceReport = {
  state: 'starting' | 'checking' | 'ready' | 'failed' | 'stopped'
  lastSuccess?: string
  nextCheck?: string
  intervalMs: number
  snapshot?: Snapshot
  stale: boolean
}
