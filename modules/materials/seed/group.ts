import type { MaterialKind } from '../../inventory/index'

export type StarterMaterial = {
  code: string
  kind: MaterialKind
  name: string
  category: string
  ins?: string
  ifct?: string
}

type Entry = readonly [code: string, name: string, reference?: { ins: string } | { ifct: string }]

// Codes belong to identities, never to a row's position in the catalogue.
export function group(kind: MaterialKind, category: string, entries: readonly Entry[]): StarterMaterial[] {
  return entries.map(([code, name, reference]) => ({ code, name, category, kind, ...reference }))
}
