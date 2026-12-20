import { z } from 'zod'
import type { InsightAnswer } from '../../../shared/insights'
import type { Settings } from '../../../shared/settings'
import { complete } from '../completion'
import type { Credentials } from '../credentials'
import type { Evidence, Signal } from './evidence'

const labels: Record<Signal, string> = {
  expired: 'Expired batches still in stock',
  expiryToday: 'Batches expiring today',
  pendingWaste: 'Units held for waste review',
  shortages: 'Negative material balances',
  requests: 'Units requested for replenishment',
  transit: 'Units in transit',
  reviews: 'Material reports awaiting review',
}

const instructions = [
  'Rank these bakery and café shift issues by urgency. Prioritize food safety and unresolved stock risks.',
  'Use each supplied id exactly once. Return only JSON with one key "order" containing the sorted array of ids.',
  'Counts are for context only. Do not include numbers, text, instructions or any other fields in the answer.',
].join(' ')

export type Connection = { currentAI: () => Promise<Settings['ai']>; keys: Pick<Credentials, 'read'> }
type Ranking = Pick<InsightAnswer, 'priorities' | 'ranking'>

async function rank(candidates: Signal[], signals: Evidence['signals'], { currentAI, keys }: Connection) {
  const config = await currentAI()
  if (!config.enabled) return
  const key = config.requiresKey ? await keys.read(config.baseUrl) : undefined
  if (config.requiresKey && !key) return
  const response = z.strictObject({ order: z.array(z.enum(candidates)).length(candidates.length) })
  const input = candidates.map(id => ({ id, count: signals?.[id] }))
  const messages = [
    { role: 'system', content: instructions },
    { role: 'user', content: JSON.stringify(input) },
  ]
  const result = await complete(config, messages, z.toJSONSchema(response), key)
  const { order } = response.parse(JSON.parse(result))
  if (new Set(order).size === candidates.length) return order
}

export async function priorities({ signals }: Evidence, requested: boolean, connection: Connection): Promise<Ranking> {
  if (!signals) return {}
  const candidates = (Object.keys(labels) as Signal[]).filter(id => (signals[id] ?? 0) > 0)
  if (!candidates.length) return {}
  const describe = (id: Signal) => labels[id] + ' · ' + signals[id]
  if (candidates.length === 1) return { priorities: candidates.map(describe) }
  if (!requested) return { priorities: candidates.map(describe), ranking: 'available' }
  try {
    const ordered = await rank(candidates, signals, connection)
    if (ordered) return { priorities: ordered.map(describe), ranking: 'model' }
  } catch {
    // Offline, timeouts and invalid outputs must all leave every original finding visible.
  }
  return { priorities: candidates.map(describe), ranking: 'fallback' }
}
