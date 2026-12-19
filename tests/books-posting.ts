import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import type { openStore } from '../server/store'
import type { BookChange } from '../shared/books'
import { bookField } from './books-fixture'
import { prepareSites } from './sites-fixture'

type Store = Awaited<ReturnType<typeof openStore>>

const chart: BookChange[] = [
  { kind: 'account', code: '1100', name: 'Bank', category: 'asset' },
  { kind: 'account', code: '3000', name: 'Capital', category: 'equity' },
  { kind: 'period', start: '2026-04-01', end: '2026-04-30' },
  { kind: 'account', code: '5000', name: 'Packaging', category: 'expense' },
]

export const opening: BookChange = {
  kind: 'opening', date: '2026-04-01', narration: 'Initial company balances',
  lines: [
    { code: '1100', side: 'debit', paise: 100000 },
    { code: '3000', side: 'credit', paise: 100000 },
  ],
}

export async function seedChange(store: Store, change: BookChange) {
  const { company, revision } = await store.company.books()
  if (!company) throw new Error('Seed the legal company before the books.')
  return store.company.saveBook({ id: randomUUID(), companyId: company.id, revision, change }, 'fixture-owner')
}

export async function seedBooks(store: Store) {
  const { company } = await prepareSites(store)
  for (const change of chart) await seedChange(store, change)
  return company
}

export async function seedOpening(store: Store) {
  const company = await seedBooks(store)
  await seedChange(store, opening)
  return company
}

export async function fillLine(page: Page, number: number, code: string, side: 'debit' | 'credit', amount: string) {
  await bookField(page, 'Account ' + number).selectOption(code)
  await bookField(page, 'Side ' + number).selectOption(side)
  await bookField(page, 'Amount ' + number).fill(amount)
}

export const journal: BookChange = {
  kind: 'journal', date: '2026-04-06', narration: 'Packaging purchase',
  lines: [
    { code: '5000', side: 'debit', paise: 12550 },
    { code: '1100', side: 'credit', paise: 12550 },
  ],
}

export async function seedJournal(store: Store) {
  const company = await seedOpening(store)
  await seedChange(store, journal)
  return company
}
