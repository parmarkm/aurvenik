import { eq, sql } from 'drizzle-orm'
import { integer, pgTable, text } from 'drizzle-orm/pg-core'
import type { Sale } from '../../../shared/contracts'
import { CustomerError, customerRefSchema, privacyNotice, type CustomerOrder, type CustomerRef } from '../../../shared/customers'
import { readPaidOrders } from '../saleRows'
import { authorize, checkSession, type Reader, type Writer } from './access'
import { current, lockEvents } from './rows'

const links = pgTable('customer_sales', {
  saleId: text('sale_id').primaryKey(),
  customerId: text('customer_id').notNull(),
  revision: integer().notNull(),
  actor: text().notNull(),
  notice: text(),
})

export const createLinks = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS customer_sales (
      sale_id text PRIMARY KEY REFERENCES counter_sales(operation_id),
      customer_id text NOT NULL, revision integer NOT NULL, actor text NOT NULL,
      FOREIGN KEY (customer_id, revision) REFERENCES customer_events(customer_id, revision)
    );
    ALTER TABLE customer_sales ADD COLUMN IF NOT EXISTS notice text;
    CREATE INDEX IF NOT EXISTS customer_orders_by_id ON customer_sales (customer_id);
  END $$
`

// Validate before reserving the receipt number and link after insert in the same transaction.
// Checkout recovers an exact retry before it needs to revalidate this selection.
export async function prepareCustomerSale(
  tx: Writer, customer: CustomerRef, actor: string, notice?: typeof privacyNotice.notice,
) {
  const parsed = customerRefSchema.safeParse(customer)
  if (!parsed.success) throw new CustomerError('Customer selection is invalid. Find the customer again.', 422)
  const { id, revision } = parsed.data
  await tx.execute(lockEvents)
  const { companyId } = await authorize(tx, actor)
  const profile = await current(tx, companyId, id)
  if (profile?.revision !== revision) {
    throw new CustomerError('Customer details changed. Find the customer again before payment.', 422)
  }
  if (notice !== privacyNotice.notice) {
    throw new CustomerError('Ask permission to link this visit. Review the customer or continue as walk-in.', 422)
  }
  return async (sale: Sale) => {
    await tx.insert(links).values({ saleId: sale.operationId, customerId: id, revision, actor, notice })
    checkSession()
  }
}

export async function orders(tx: Reader, customerId: string): Promise<CustomerOrder[]> {
  const rows = await tx.select({ id: links.saleId }).from(links).where(eq(links.customerId, customerId))
  return readPaidOrders(tx, rows.map(row => row.id))
}
