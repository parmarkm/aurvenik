import { vi } from 'vitest'
import { catalog } from '../shared/catalog'

export function sampleMenu() {
  return {
    read: async () => ({ revision: 0, products: catalog.map(product => ({ ...product, active: true })) }),
    save: vi.fn(),
  }
}

export function counterFixture() {
  return {
    menu: sampleMenu(),
    batches: { label: vi.fn(), schedule: vi.fn(), dispatch: vi.fn(), receive: vi.fn(), complete: vi.fn(), day: vi.fn(), read: vi.fn(), save: vi.fn() },
    recipes: { list: vi.fn(), save: vi.fn() },
    holds: { ticket: vi.fn(), claim: vi.fn(), release: vi.fn(), list: vi.fn(), hold: vi.fn(), discard: vi.fn() },
  }
}
