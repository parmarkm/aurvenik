import { useEffect, useState } from 'react'
import type { Reference, ReferenceWorksheet } from '../../shared/reference'
import type { Observation, Section, TrialRun } from '../../shared/trials'
import type { View } from './model'

const sections: Record<string, Section> = {
  stores: 'weighing', batch: 'lots', lots: 'lots', weigh: 'weighing', process: 'process',
  balance: 'assembly', measure: 'measurements', panel: 'panel', taste: 'assessment',
  hold: 'transport', cost: 'costs', decision: 'decision', localComparison: 'costs',
}

export function worksheetSection(page: ReferenceWorksheet) {
  return sections[page.section] ?? 'decision'
}

export function latestSheets(items: Observation[], page: number) {
  const latest = new Map<string, Observation>()
  for (const item of items) {
    if (item.worksheet?.page === page) latest.set(item.worksheet.instance, item)
  }
  return latest
}

export function worksheetPages(reference: Reference, run: TrialRun) {
  const guide = reference.guides.find(p => p.productId === run.formula.productId)
  return guide?.worksheets.filter(page => page.section !== 'gtin') ?? []
}

export function useWorksheets({ client, run }: View) {
  const [pages, set] = useState<ReferenceWorksheet[]>()
  const [load] = useState(() => client.reference)
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!run.referenceId) return
    let open = true
    load(run.referenceId).then(reference => {
      if (open) set(worksheetPages(reference, run))
    }).catch(() => { if (open) fail(true) })
    return () => { open = false }
  }, [run.id, run.referenceId, load, attempt])
  return { pages, failed, retry: () => { fail(false); retry(attempt + 1) } }
}
