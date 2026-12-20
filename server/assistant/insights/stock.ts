import type { DashboardBatch, DashboardData } from '../../../shared/dashboard'
import { asOf, evidence, type Evidence } from './evidence'

type Batches = DashboardBatch[]
const name = (row: DashboardBatch) => '#' + row.number + ' ' + row.name

function totals(rows: Batches) {
  return rows.reduce((sum, row) => ({
    available: sum.available + row.availableOutlet,
    bakery: sum.bakery + row.availableBakery,
    reserved: sum.reserved + row.reserved,
    transit: sum.transit + row.transit,
    requests: sum.requests + row.requested,
    pendingWaste: sum.pendingWaste + row.pendingWaste,
    discarded: sum.discarded + row.waste,
  }), { available: 0, bakery: 0, reserved: 0, transit: 0, requests: 0, pendingWaste: 0, discarded: 0 })
}

function available(row: DashboardBatch) {
  return name(row) + ' · ' + row.availableOutlet + ' free at outlet · ' + row.availableBakery + ' free in bakery · ' + row.reserved + ' reserved'
}

const source = (data: DashboardData) => 'Live dashboard · active or recently changed batches · ' + asOf(data.asOf)
const stocked = (row: DashboardBatch) => row.bakery + row.outlet + row.transit > 0

export function dashboard(data: DashboardData): Evidence {
  const { available: free, bakery, reserved, transit, requests, pendingWaste } = totals(data.batches)
  const signals = {
    expired: data.batches.filter(row => row.expired && stocked(row)).length,
    expiryToday: data.batches.filter(row => row.expiry === data.today && stocked(row)).length,
    transit, requests, pendingWaste,
    shortages: data.materials?.shortages, reviews: data.materials?.pending,
  }
  return {
    source: source(data), signals,
    summary: free + ' free at outlet · ' + bakery + ' free in bakery · ' + reserved + ' reserved · ' + transit + ' in transit',
    rows: data.batches.map(available),
  }
}

export function batch(data: DashboardData) {
  const rows = data.batches.filter(row => !row.purchase)
  const made = rows.reduce((sum, row) => sum + row.produced, 0)
  const status = (row: DashboardBatch) => [row.stage, row.readyAt && 'expected ' + row.readyAt].filter(Boolean).join(' · ')
  return evidence(source(data), rows.length + ' bakery batches · ' + made + ' units produced across these batches',
    rows.map(row => [name(row), row.produced + ' produced of ' + row.planned + ' planned', status(row)].filter(Boolean).join(' · ')))
}

export function transfers(data: DashboardData) {
  const rows = data.batches.filter(row => row.requested || row.transit)
  const sum = totals(rows)
  return evidence(source(data), sum.requests + ' units requested · ' + sum.transit + ' in transit',
    rows.map(row => name(row) + ' · ' + row.requested + ' requested · ' + row.transit + ' in transit'))
}

export function expiry(data: DashboardData) {
  const rows = data.batches.filter(row => stocked(row) && (row.expired || row.expiry === data.today))
  const expired = rows.filter(row => row.expired).length
  return evidence(source(data), expired + ' expired batches still in stock · ' + (rows.length - expired) + ' expiring on ' + data.today,
    rows.map(row => name(row) + ' · expiry ' + row.expiry + (row.expired ? ' · blocked from sale' : '')))
}

export function waste(data: DashboardData) {
  const rows = data.batches.filter(row => row.pendingWaste || row.waste)
  const sum = totals(rows)
  return evidence(source(data), sum.pendingWaste + ' units pending review · ' + sum.discarded + ' recorded as waste',
    rows.map(row => name(row) + ' · ' + row.pendingWaste + ' pending · ' + row.waste + ' recorded'))
}

export function purchases(data: DashboardData) {
  const rows = data.batches.filter(row => row.purchase)
  return evidence(source(data), rows.length + ' purchased lots · ' + totals(rows).available + ' free units at outlet', rows.map(available))
}
