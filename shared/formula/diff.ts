import type { Formula } from './schema'

type Difference = { path: string; label: string; before: string; after: string }
type Row = Record<string, unknown>

const unit: Record<string, string> = {
  temperature: '°C', min: ' min', max: ' min', timerSeconds: ' s', unitMg: ' mg',
  recoveryBps: ' bp', allowanceBps: ' bp', mgPerUnit: ' mg', referenceGross: ' mg', referencePrepared: ' mg',
}

function render(value: unknown, key: string, parent: Row) {
  if (value === undefined || value === '') return '—'
  const quantity = ['quantity', 'pack', 'reserve', 'extra'].includes(key)
  const suffix = quantity ? ' ' + (parent.mgPerUnit && key !== 'quantity' ? 'mg' : parent.unit) : unit[key] ?? ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value) + suffix
}

function fields(a: Row, b: Row, path: string, label: string): Difference[] {
  const changes: Difference[] = []
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (key === 'id') continue
    const before = render(a[key], key, a), after = render(b[key], key, b)
    if (before === after) continue
    const title = key.replace(/[A-Z]/g, c => ' ' + c.toLowerCase())
    changes.push({ path: path + key, label: label + title, before, after })
  }
  return changes
}

function rows(a: Row[], b: Row[], path: string): Difference[] {
  const changes: Difference[] = []
  for (const id of new Set([...a, ...b].map(r => r.id))) {
    const source = a.findIndex(r => r.id === id), target = b.findIndex(r => r.id === id)
    const index = target < 0 ? source : target
    const row = b[target] ?? a[source]
    const prefix = path + '[' + index + '].'
    const label = [path, index + 1, row.component, row.material].filter(Boolean).join(' ') + ' · '
    if (source >= 0 && target >= 0 && source !== target) {
      changes.push({ path: prefix + 'order', label: label + 'order', before: String(source + 1), after: String(target + 1) })
    }
    changes.push(...fields(a[source] ?? {}, b[target] ?? {}, prefix, label))
  }
  return changes
}

export function formulaDiff(before: Formula, after: Formula) {
  const { ingredients, steps, programme: { stages, ...settings }, ...profile } = before
  const { ingredients: next, steps: method, programme: { stages: heating, ...setup }, ...identity } = after
  return [
    ...fields(profile, identity, '', ''),
    ...rows(ingredients, next, 'ingredients'),
    ...rows(steps, method, 'steps'),
    ...fields(settings, setup, 'programme.', 'Equipment · '),
    ...rows(stages, heating, 'programme.stages'),
  ]
}
