import type { ProcurementRecord } from '../procurement'

export function grouped<T>(rows: readonly T[], identify: (row: T) => string | undefined) {
  const result = new Map<string, T[]>()
  for (const row of rows) {
    const key = identify(row)
    if (!key) continue
    const group = result.get(key)
    if (group) group.push(row)
    else result.set(key, [row])
  }
  return result
}

// A quote or its parent indent can be consumed. Keep the shared status rule,
// passing just the orders and closures that reference those two documents.
export function references(records: readonly ProcurementRecord[]) {
  const events = new Map<string, ProcurementRecord[]>()
  for (const record of records) {
    if (record.action !== 'order' && record.action !== 'close') continue
    const targets = record.action === 'close' ? [record.targetId] : [record.quoteId, record.indentId]
    for (const id of targets) {
      if (!id) continue
      const rows = events.get(id) ?? []
      rows.push(record)
      events.set(id, rows)
    }
  }
  return (id: string, indentId?: string) => [...events.get(id) ?? [], ...events.get(indentId ?? '') ?? []]
}
