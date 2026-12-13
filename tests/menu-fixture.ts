import { vi } from 'vitest'
import { catalog } from '../shared/catalog'

export function sampleMenu() {
  return {
    read: async () => ({ revision: 0, products: catalog.map(product => ({ ...product, active: true })) }),
    save: vi.fn(),
  }
}
