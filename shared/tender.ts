import { z } from 'zod'

const paise = z.int().nonnegative()
export const tenderSchema = z.strictObject({
  cash: paise.optional(),
  upi: paise.optional(),
  card: paise.optional(),
})

export type TenderAllocation = z.infer<typeof tenderSchema>
export type TenderTotals = Required<TenderAllocation>

type Paid = { total: number; tender?: unknown }

export function receiptTender({ total, tender }: Paid): TenderTotals | null {
  if (!paise.safeParse(total).success) return null
  if (tender === undefined) return { cash: total, upi: 0, card: 0 }
  const parsed = tenderSchema.safeParse(tender)
  if (!parsed.success) return null
  const { cash = 0, upi = 0, card = 0 } = parsed.data
  if (cash + upi + card !== total) return null
  return { cash, upi, card }
}

// Only confirmed, fully paid receipts enter here. An invalid allocation
// prevents a partial total from being presented as a reconciled amount.
export function sumTender(receipts: readonly Paid[]): TenderTotals | null {
  const totals: TenderTotals = { cash: 0, upi: 0, card: 0 }
  for (const receipt of receipts) {
    const tender = receiptTender(receipt)
    if (!tender) return null
    totals.cash += tender.cash
    totals.upi += tender.upi
    totals.card += tender.card
  }
  return Number.isSafeInteger(totals.cash + totals.upi + totals.card) ? totals : null
}
