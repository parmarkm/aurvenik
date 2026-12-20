import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { Duty, WorkforceInput } from '../shared/workforce'
import { prepareSites } from '../tests/sites-fixture'
import { buildApp } from './app'
import { openStore } from './store'

const owner = 'fixture-owner'
const date = '2026-12-20'

async function signIn(app: ReturnType<typeof buildApp>, username: string, password: string) {
  const res = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
  expect(res.statusCode).toBe(200)
  const headers = { cookie: String(res.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': res.json().context }
  return {
    put: (url: string, payload: object = {}) => app.inject({ method: 'PUT', url, headers, payload }),
    ask: (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', headers, payload: { prompt } }),
  }
}

async function practice(role: 'cashier' | 'executive-chef') {
  const store = await openStore(undefined, () => new Date(date + 'T10:00:00Z'))
  const app = buildApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const password = randomUUID()
  const username = 'team'
  await store.directory.setup({ username: owner, password, operationId: randomUUID() })
  await store.directory.save({ username, role, password, active: true, revision: 1, operationId: randomUUID() }, owner)
  const { company, bakery, cafe } = await prepareSites(store)
  const save = async (change: WorkforceInput['change']) => {
    const { revision, directory } = await store.workforce.read()
    const stamp = { id: randomUUID(), revision, companyId: company.id, directoryRevision: directory.revision }
    await store.workforce.save({ ...stamp, change }, owner)
  }
  await save({ kind: 'mapping', mapping: { bakeryId: bakery.id, outletId: cafe.id } })
  const assign = async (duties: Duty[]) => {
    const employee = { code: 'E01', name: 'Sample Person', job: 'Shift staff', username, active: true, duties }
    await save({ kind: 'employee', employee })
    return signIn(app, username, password)
  }
  return { store, assign, login: (name = username) => signIn(app, name, password) }
}

type Session = Awaited<ReturnType<typeof signIn>>

// An empty write reaches input validation only when the account is authorized.
async function checkWrites(session: Session, paths: string[], allowed: boolean) {
  for (const url of paths) expect((await session.put(url)).statusCode, url).toBe(allowed ? 400 : 403)
}

async function checkPrompts(session: Session, prompts: string[], allowed: boolean, task: string) {
  for (const prompt of prompts) {
    const result = await session.ask(prompt)
    expect(result.statusCode, prompt).toBe(allowed ? 200 : 403)
    if (allowed) expect(result.json(), prompt).toEqual({ task })
  }
}

async function checkMaterials(session: Session, allowed: boolean) {
  await checkWrites(session, ['/api/materials/receipts', '/api/materials/bills'], allowed)
  await checkPrompts(session, ['Receive 2 kg of Wheat flour'], allowed, 'materials')
  await checkPrompts(session, [
    'Receive materials', 'New purchase bill from City Mill invoice CM-01', 'Receive invoice for PO-4', 'Read invoice',
  ], allowed, 'inventory')
}

async function checkDispatch(session: Session, allowed: boolean) {
  await checkWrites(session, ['/api/batches/1/dispatches'], allowed)
  const expired = await session.put('/api/batches/1/waste/bakery', { expiredTransfer: true })
  expect(expired.statusCode).toBe(allowed ? 400 : 403)
  await checkPrompts(session, [
    'Dispatch 7 units from batch 1', 'Dispatch pieces 1, 2, 3 from batch 1',
    'Return expired piece 2 from dispatch 1 of batch 1', 'Return 3 expired units from batch 1 to bakery',
  ], allowed, 'batch')
}

async function checkProducts(session: Session, allowed: boolean) {
  await checkWrites(session, ['/api/purchases', '/api/batches/1/receipts'], allowed)
  const expired = await session.put('/api/batches/1/waste/outlet', { expiredTransfer: true })
  expect(expired.statusCode).toBe(allowed ? 400 : 403)
  await checkPrompts(session, [
    'Receive products', 'Receive resale product', 'Receive 6 of item Lime Soda', 'Receive 7 units from batch 1',
    'Receive pieces 1, 3 from dispatch 1 of batch 1', 'Receive 2 units from dispatch 2 of batch 1',
    'Receive expired piece 2 from dispatch 1 of batch 1', 'Receive 4 expired units from batch 1 at outlet',
  ], allowed, 'batch')
}

test('EMP-005 material receipt and dispatch are independent bakery grants', async () => {
  const { login, assign } = await practice('executive-chef')
  const legacy = await login()
  await checkMaterials(legacy, true)
  await checkDispatch(legacy, true)
  await checkProducts(legacy, false)
  const linked = await assign([])
  await checkMaterials(linked, false)
  await checkDispatch(linked, false)
  await checkPrompts(linked, ['Show purchase bills', 'Read quotation'], true, 'inventory')
  await checkWrites(linked, ['/api/batches/1/waste/bakery'], true)
  await checkPrompts(linked, ['Report 1 unit as bakery waste from batch 1'], true, 'batch')
  const buyer = await assign(['materialReceipt'])
  await checkMaterials(buyer, true)
  await checkDispatch(buyer, false)
  const sender = await assign(['dispatch'])
  await checkMaterials(sender, false)
  await checkDispatch(sender, true)
}, 30_000)

test('EMP-005 a Barista can request replenishment without receipt duties and cannot receive materials', async () => {
  const { login, assign } = await practice('cashier')
  const legacy = await login()
  await checkProducts(legacy, true)
  await checkMaterials(legacy, false)
  const linked = await assign([])
  await checkProducts(linked, false)
  await checkWrites(linked, ['/api/batches/1/waste/outlet'], true)
  await checkPrompts(linked, ['Request 2 units from bakery batch 1', 'Report 1 unit as outlet waste from batch 1'], true, 'batch')
  const receiver = await assign(['productReceipt'])
  await checkProducts(receiver, true)
  await checkMaterials(receiver, false)
  await checkDispatch(receiver, false)
}, 30_000)

test('EMP-005 the stock reviewer can return goods but only the Owner can pay or credit a supplier', async () => {
  const { store, login, assign } = await practice('executive-chef')
  const lead = await assign(['bakeryReview'])
  const admin = await login(owner)
  const bill = await store.materialBills.receive({
    operationId: randomUUID(), supplier: 'City Mill', invoiceDate: date, invoiceNumber: 'CM-01',
    lines: [{ code: 'ING-0001', quantity: 100, amount: 1000, tax: 0 }],
  }, owner)
  const url = '/api/materials/settlements'
  const details = { date, billId: bill.operationId, amount: 100, reason: 'Supplier adjustment' }
  const returned = { ...details, operationId: randomUUID(), action: 'return', quantity: 10,
    receiptId: bill.lines[0].receiptId, reference: 'RET-01' }
  await checkPrompts(lead, ['Return stock for purchase bill CM-01'], true, 'inventory')
  expect((await lead.put(url, returned)).json()).toMatchObject({ actor: 'team', action: 'return' })
  const payment = ['Record payment for purchase bill CM-01', 'Record credit note for purchase bill CM-01']
  await checkPrompts(lead, payment, false, 'inventory')
  await checkPrompts(admin, payment, true, 'inventory')
  for (const action of ['payment', 'credit']) {
    const command = { ...details, operationId: randomUUID(), action, reference: action + '-1' }
    expect((await lead.put(url, command)).statusCode).toBe(403)
    expect((await admin.put(url, command)).json()).toMatchObject({ actor: owner, action })
  }
}, 30_000)
