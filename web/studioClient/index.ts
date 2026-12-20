import type { StudioBook, StudioChange, StudioReceipt, Draft, EvidenceTarget } from '../../shared/studio'
import type { Recipe } from '../../shared/recipes'
import type { Reference } from '../../shared/reference'
import type { TrialIntent } from '../../shared/trialPrompt'

export type StudioView = 'library' | 'trials' | 'production' | 'import'
export type StudioClient = {
  book: StudioBook
  siteId: string
  legacy: (Recipe & { name: string })[]
  intent?: TrialIntent
  initial?: Omit<Draft, 'id' | 'revision' | 'at' | 'actor'>
  busy: boolean
  onLeave?: (check: () => boolean) => () => void
  go: (view: StudioView, intent?: TrialIntent, initial?: StudioClient['initial']) => void
  confirm: (change: StudioChange, summary: string, saved?: (result: StudioReceipt) => void) => void
  attach: (target: EvidenceTarget, saved: (id: string) => void) => void
  file: (id: string) => string
  inventory: (runId: string) => void
  reference: (id: string) => Promise<Reference>
}
