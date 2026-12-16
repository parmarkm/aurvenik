import { createHash, randomUUID } from 'node:crypto'
import { desc, eq, lte, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { plans } from './batchRows'
import { catalog } from '../../shared/catalog'
import { menuEditSchema, MenuError, validateProduct, type MenuData, type MenuEdit, type MenuProduct } from '../../shared/products'

type Reader = Pick<PgliteDatabase, 'selectDistinctOn'>

// One immutable item version per command. Its position stays fixed on rename
// and archive, so a prior revision can be read without copying the entire menu.
const history = pgTable('counter_menu_history', {
  operationId: text('operation_id').primaryKey(),
  fingerprint: text('fingerprint').notNull(),
  revision: integer('revision').notNull(),
  position: integer('position').notNull(),
  product: jsonb('product').$type<MenuProduct>().notNull(),
})

export async function createMenu(db: PgliteDatabase) {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS counter_menu_history (
      operation_id text PRIMARY KEY,
      fingerprint text NOT NULL,
      revision integer NOT NULL,
      position integer NOT NULL,
      product jsonb NOT NULL
    )
  `)
  const [existing] = await db.select({ revision: history.revision }).from(history).limit(1)
  if (existing) return
  await db.insert(history).values(catalog.map((product, position) => ({
    operationId: 'seed:' + product.id,
    fingerprint: '',
    revision: 0,
    position,
    product: { ...product, active: true },
  })))
}

export async function readMenu(db: Reader, revision?: number): Promise<MenuData> {
  const rows = await db.selectDistinctOn([history.position], {
    revision: history.revision, product: history.product,
  }).from(history)
    .where(revision === undefined ? undefined : lte(history.revision, revision))
    .orderBy(history.position, desc(history.revision))
  return {
    revision: rows.reduce((max, row) => Math.max(max, row.revision), 0),
    products: rows.map(row => row.product),
  }
}

function changed(a: MenuProduct | undefined, b: MenuProduct) {
  return !a || a.name !== b.name || a.price !== b.price || a.category !== b.category
    || a.active !== b.active || a.barcode !== b.barcode || a.stockMode !== b.stockMode
}

function nextVersion(menu: MenuData, edit: MenuEdit) {
  if (menu.revision !== edit.revision) {
    throw new MenuError('The menu changed. Refresh it and review your changes again.', 409)
  }
  validateProduct(edit.product, menu.products)
  if (edit.product.active && !edit.product.barcode) throw new MenuError('Assign a barcode before enabling sales.', 400)
  if (edit.product.active && !edit.product.stockMode) throw new MenuError('Choose a stock rule before enabling sales.', 400)
  const product = { ...edit.product, id: edit.product.id ?? randomUUID() }
  const position = edit.product.id ? menu.products.findIndex(p => p.id === product.id) : menu.products.length
  const revision = changed(menu.products[position], product) ? menu.revision + 1 : menu.revision
  return { revision, position, product }
}

async function protectRule(tx: Pick<PgliteDatabase, 'select'>, prior: MenuProduct | undefined, product: MenuProduct) {
  if (!prior || (prior.stockMode ?? 'batch') === (product.stockMode ?? 'batch')) return
  const [plan] = await tx.select({ number: plans.number }).from(plans)
    .where(sql`${plans.snapshot}->>'productId' = ${product.id}`).limit(1)
  if (plan) throw new MenuError('This item has a batch or delivery. Keep its stock rule and create a separate item for a different rule.', 409)
}

async function save(db: PgliteDatabase, input: MenuEdit) {
  const parsed = menuEditSchema.safeParse(input)
  if (!parsed.success) throw new MenuError('Check the product details and try again.', 400)
  const edit = parsed.data
  const { operationId } = edit
  const fingerprint = createHash('sha256').update(JSON.stringify(edit)).digest('hex')
  // PGlite serializes transactions on one connection. Resolve retries before
  // checking the editor's revision, including after another item has changed.
  return db.transaction(async tx => {
    const [prior] = await tx.select().from(history).where(eq(history.operationId, operationId))
    if (prior) {
      if (prior.fingerprint !== fingerprint) throw new MenuError('This change ID was already used.', 409)
      return readMenu(tx, prior.revision)
    }
    const menu = await readMenu(tx)
    const version = nextVersion(menu, edit)
    await protectRule(tx, menu.products[version.position], version.product)
    await tx.insert(history).values({ operationId, fingerprint, ...version })
    return readMenu(tx)
  })
}

export function menuStore(db: PgliteDatabase) {
  return {
    read: () => readMenu(db),
    save: (edit: MenuEdit) => save(db, edit),
  }
}
