import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { createSales, insertSale } from '../server/store/saleRows'
import type { TenderAllocation } from '../shared/tender'

export const beforeCutoff = '2026-12-13T20:20:00.000Z'
export const cutoff = '2026-12-13T20:30:00.000Z'
export const closeClock = () => new Date(beforeCutoff)

type Fixture = {
  total: number
  tender?: TenderAllocation
  createdAt?: string
  billing?: 'credit'
}

export async function seedCollections(path: string, examples: Fixture[]) {
  const client = new PGlite(path)
  const db = drizzle(client)
  try {
    await db.execute(createSales)
    for (const { total, tender, billing, createdAt = beforeCutoff } of examples) {
      const operationId = randomUUID()
      await insertSale(db, {
        operationId, fingerprint: operationId, businessDay: '2026-12-14',
        receipt: {
          createdAt, total, service: 'Takeaway', tender, billing,
          lines: [{ productId: 'coffee', name: 'Sample coffee', quantity: 1, price: total }],
        },
      })
    }
  } finally { await client.close() }
}
