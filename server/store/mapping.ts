import { z } from 'zod'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { previewMapping, type MappingSource } from '../../shared/mapping'
import { readCompletedOutputs } from './batchRows'
import { readCompany } from './company'
import { readMaterialBillTotals } from './materialBillsRows'
import { readRegistrations } from './registrations'
import { readPaidHistory } from './saleRows'
import { readSites } from './sites'
import { linkedCompanyId } from './tradingBrand'

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })
const timestamp = z.iso.datetime({ offset: true })

function receiptDate(value: string) {
  return timestamp.safeParse(value).success ? calendar.format(new Date(value)) : ''
}

type Reader = Pick<PgliteDatabase, 'select'>

async function snapshot(tx: Reader) {
  const company = await readCompany(tx)
  return {
    company, linked: !!company && await linkedCompanyId(tx) === company.id,
    sites: await readSites(tx), periods: await readRegistrations(tx),
    sales: await readPaidHistory(tx),
    bills: await readMaterialBillTotals(tx),
    batches: await readCompletedOutputs(tx),
  }
}

function sources({ sales, bills, batches }: Awaited<ReturnType<typeof snapshot>>): MappingSource[] {
  return [
    ...sales.map<MappingSource>(row => ({
      kind: 'sale', reference: `Receipt #${row.number}`, date: receiptDate(row.createdAt), amount: row.total,
    })),
    ...bills.map<MappingSource>(row => ({
      kind: 'bill', reference: `${row.supplier} · ${row.invoiceNumber}`, date: row.invoiceDate ?? '', amount: row.total,
    })),
    ...batches.map<MappingSource>(row => ({
      kind: 'batch', reference: `Batch #${row.number}`, date: row.manufactured ?? '', amount: row.quantity,
    })),
  ]
}

export function mappingStore(db: PgliteDatabase) {
  return {
    async previewMapping(page = 1) {
      const data = await db.transaction(snapshot, { accessMode: 'read only', isolationLevel: 'repeatable read' })
      const { company, linked, sites, periods } = data
      return previewMapping({ company, linked, sites, periods, sources: sources(data) }, page)
    },
  }
}
