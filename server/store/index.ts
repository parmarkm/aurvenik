import { createHash } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { desc, eq, sql } from 'drizzle-orm'
import { date, jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { catalog } from '../../shared/catalog'
import type { Checkout, OrderItem, Sale, SaleLine, SalesSummary } from '../../shared/contracts'
import { defaultSettings, receiptInfo } from '../../shared/settings'
import { createSettings, readSettings, settingsStore } from './settings'

type Clock = () => Date
type Receipt = Omit<Sale, 'number' | 'operationId'>

const sales = pgTable('counter_sales', {
  number: serial('number').primaryKey(),
  operationId: text('operation_id').notNull().unique(),
  fingerprint: text('fingerprint').notNull(),
  businessDay: date('business_day').notNull(),
  receipt: jsonb('receipt').$type<Receipt>().notNull(),
})

const createSales = sql`
  CREATE TABLE IF NOT EXISTS counter_sales (
    number serial PRIMARY KEY,
    operation_id text NOT NULL UNIQUE,
    fingerprint text NOT NULL,
    business_day date NOT NULL,
    receipt jsonb NOT NULL
  )
`

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })

function fingerprint({ service, items }: Checkout): string {
  // A client may rebuild a cart in a different display order after reconnecting.
  const cart = items
    .map(({ productId, quantity }) => [productId, quantity] as const)
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
  return createHash('sha256').update(JSON.stringify([service, cart])).digest('hex')
}

function priceLine({ productId, quantity }: OrderItem): SaleLine {
  const product = catalog.find(({ id }) => id === productId)
  if (!product) {
    throw Object.assign(new Error('Unknown product in cart.'), { statusCode: 400 })
  }
  return { productId, quantity, name: product.name, price: product.price }
}

function makeReceipt(input: Checkout, now: Date): Receipt {
  const lines = input.items.map(priceLine)
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0)
  return { createdAt: now.toISOString(), service: input.service, lines, total }
}

function readSale({ number, operationId, receipt }: typeof sales.$inferSelect): Sale {
  return { number, operationId, ...receipt }
}

function replay(prior: typeof sales.$inferSelect, key: string): Sale {
  if (prior.fingerprint !== key) {
    throw Object.assign(new Error('This checkout ID was used for a different order.'), {
      statusCode: 409,
    })
  }
  return readSale(prior)
}

function checkout(db: PgliteDatabase, input: Checkout, clock: Clock): Promise<Sale> {
  const { operationId } = input
  const key = fingerprint(input)
  // PGlite serializes transactions on its single connection. Replay the snapshot
  // before looking at today's prices, even when a product is no longer sold.
  return db.transaction(async (tx) => {
    const [prior] = await tx.select().from(sales).where(eq(sales.operationId, operationId))
    if (prior) return replay(prior, key)

    const now = clock()
    const saved = await readSettings(tx)
    const snapshot = receiptInfo({ ...defaultSettings, ...saved })
    const [row] = await tx.insert(sales).values({
      operationId,
      fingerprint: key,
      businessDay: calendar.format(now),
      receipt: { ...makeReceipt(input, now), receiptInfo: snapshot },
    }).returning()
    if (!row) throw new Error('Missing receipt after checkout.')
    return readSale(row)
  })
}

async function today(db: PgliteDatabase, clock: Clock): Promise<SalesSummary> {
  const day = calendar.format(clock())
  const rows = await db.select().from(sales)
    .where(eq(sales.businessDay, day))
    .orderBy(desc(sales.number))
  const total = rows.reduce((sum, { receipt }) => sum + receipt.total, 0)
  return { day, count: rows.length, total, sales: rows.map(readSale) }
}

export async function openStore(dataDir?: string, clock: Clock = () => new Date()) {
  const client = new PGlite(dataDir)
  const db = drizzle(client)
  try {
    await db.execute(createSales)
    await db.execute(createSettings)
  } catch (error) {
    await client.close()
    throw error
  }

  return {
    settings: settingsStore(db),
    checkout: (input: Checkout) => checkout(db, input, clock),
    today: () => today(db, clock),
    close: () => client.close(),
  }
}
