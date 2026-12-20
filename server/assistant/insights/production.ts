import type { Snapshot } from '../../../shared/intelligence/report'
import type { InventoryView } from '../../../shared/inventory'
import type { MaterialBill } from '../../../shared/materialBills'
import { billBalance, type MaterialSettlement } from '../../../shared/materialSettlement'
import type { PlanningCalendar } from '../../../shared/planning/calendar'
import { latestSuppliers, procurementStatus, type ProcurementRecord } from '../../../shared/procurement'
import { asOf, evidence, inr } from './evidence'

export function inventory({ balances, reviews }: InventoryView) {
  const shortages = balances.filter(row => row.available < 0).length
  const pending = reviews.filter(row => row.status === 'pending').length
  return evidence('Inventory balances and reviews',
    balances.length + ' balances · ' + shortages + ' negative · ' + pending + ' reports pending review',
    balances.map(row => {
      const unit = row.kind === 'ingredient' ? ' g' : ' units'
      return row.name + ' · ' + row.onHand + unit + ' on hand · ' + row.available + unit + ' available'
    }))
}

export function materials({ balances }: InventoryView) {
  const ingredients = balances.filter(row => row.kind === 'ingredient').length
  return evidence('Material movement totals',
    ingredients + ' ingredients · ' + (balances.length - ingredients) + ' packaging items with balances',
    balances.map(row => {
      const unit = row.kind === 'ingredient' ? ' g' : ' units'
      return row.name + ' · ' + row.received + unit + ' received · ' + row.used + unit + ' used · ' + row.disposed + unit + ' disposed'
    }))
}

export function bills(records: MaterialBill[]) {
  const total = records.reduce((sum, row) => sum + BigInt(row.total), 0n)
  const tax = records.reduce((sum, row) => sum + BigInt(row.tax), 0n)
  return evidence('Received supplier bills · all dates',
    records.length + ' bills · gross ' + inr(total) + ' including ' + inr(tax) + ' recorded tax',
    records.map(row => row.invoiceDate + ' · ' + row.supplier + ' · ' + row.invoiceNumber + ' · ' + inr(row.total)))
}

export function suppliers(records: ProcurementRecord[]) {
  const profiles = latestSuppliers(records)
  const active = profiles.filter(row => row.active)
  const credit = active.filter(row => row.creditDays).length
  return evidence('Current supplier profiles', active.length + ' active suppliers · ' + credit + ' with credit days recorded',
    profiles.map(row => row.supplier + ' · ' + (row.active ? 'active' : 'inactive') + ' · credit days ' + (row.creditDays ?? 'unset')))
}

export function procurement(records: ProcurementRecord[], bills: MaterialBill[]) {
  const rows = records.filter(row => row.action !== 'supplier' && row.action !== 'close')
    .map(row => ({ row, status: procurementStatus(row, records, bills) }))
  const pending = rows.filter(({ row, status }) => row.action === 'order' && (status === 'open' || status === 'partial'))
  return evidence('Procurement history and linked bills', rows.length + ' purchasing documents · ' + pending.length + ' outstanding orders',
    rows.map(({ row, status }) => '#' + row.number + ' ' + row.action + ' · ' + status))
}

export function forecast(snapshot?: Snapshot) {
  if (!snapshot) return evidence('Background intelligence', 'No completed forecast yet.', [])
  const { signals, products, materials } = snapshot
  const urgent = signals.filter(signal => signal.urgent).length
  return evidence('Last saved forecast · ' + asOf(snapshot.asOf), products + ' products · ' + materials + ' materials · ' + urgent + ' urgent alerts',
    signals.map(row => (row.urgent ? 'Urgent · ' : '') + row.name + ' · ' + row.reason + ' · ' + row.detail))
}

export function calendar({ periods, revision }: PlanningCalendar) {
  const festivals = periods.filter(row => row.type === 'festival').length
  return evidence('Planning calendar · revision ' + revision,
    festivals + ' festival periods · ' + (periods.length - festivals) + ' season periods',
    periods.map(row => row.name + ' · ' + row.type + ' · ' + row.start + ' to ' + row.end))
}

export function settlements(rows: MaterialSettlement[]) {
  const payments = rows.filter(row => row.action === 'payment').length
  const returns = rows.filter(row => row.action === 'return').length
  const debits = rows.filter(row => row.action === 'credit' && row.debit).length
  const credits = rows.length - payments - returns - debits
  const extra = debits ? ' · ' + debits + ' debits' : ''
  const title = (row: MaterialSettlement) => row.action === 'credit' && row.debit ? 'debit' : row.action
  return evidence('Supplier settlements · all dates',
    payments + ' payments · ' + credits + ' credits · ' + returns + ' returns' + extra,
    rows.map(row => row.date + ' · ' + row.supplier + ' · ' + title(row) + ' · ' + inr(row.amount)))
}

export function payables({ bills, settlements }: { bills: MaterialBill[]; settlements: MaterialSettlement[] }) {
  const rows = bills.map(bill => ({ bill, ...billBalance(bill, settlements) }))
  const due = rows.reduce((sum, row) => sum + BigInt(row.due), 0n)
  const credit = rows.reduce((sum, row) => sum + BigInt(row.credit), 0n)
  return evidence('Purchase bills and settlements · all dates', inr(due) + ' due · ' + inr(credit) + ' supplier credit',
    rows.map(({ bill, paid, credited, due, credit }) => [
      bill.supplier, bill.invoiceNumber, inr(paid) + ' paid', credited < 0 ? inr(-credited) + ' debited' : inr(credited) + ' credited',
      inr(due) + ' due', inr(credit) + ' supplier credit',
    ].join(' · ')))
}
