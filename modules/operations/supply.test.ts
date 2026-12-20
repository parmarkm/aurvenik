import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { actionCatalogue } from '../../shared/actions/index'
import { localOnly, localOperation } from '../../shared/operations'
import { assistantLibrary } from '../../shared/promptExamples'
import { staffRoles, type StaffRole, type StaffScope } from '../../shared/staff'
import { supplyPrompt, type SupplyIntent } from '../../shared/supplyPrompt'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const prompts = actionCatalogue(0).filter(row => row.owner === 'supply')
const received = 'Receive 10 kg of ING-0001 delivery Dn-01 at BAK'
const issued = 'Issue 0.5 g of ING-0001 for trial Run-01 at BAK'
const matched = 'Match invoice CM/01 to delivery Dn-01 at BAK'

test.each<[string, SupplyIntent]>([
  ['Please show site stock at bak?', { action: 'stock', site: 'BAK' }],
  ['Set purchase defaults for ing-0001', { action: 'spec', code: 'ING-0001' }],
  ['Calculate gross pick for 111 g of ing-0001', { action: 'pick', code: 'ING-0001', quantity: '111 g' }],
  [received, { action: 'delivery', code: 'ING-0001', reference: 'Dn-01', quantity: '10 kg', site: 'BAK' }],
  [matched, { action: 'invoice', invoiceNumber: 'CM/01', reference: 'Dn-01', site: 'BAK' }],
  ['Show invoice evidence CM/01 at BAK', { action: 'file', invoiceNumber: 'CM/01', site: 'BAK' }],
  ['Show delivery evidence Dn-01', { action: 'file', reference: 'Dn-01' }],
  [issued, { action: 'issue', code: 'ING-0001', trial: 'Run-01', quantity: '0.5 g', site: 'BAK' }],
  ['Reconcile trial Run-01 at bak', { action: 'reconcile', trial: 'Run-01', site: 'BAK' }],
])('PUR-08 one local proposal retains only the supplied data: %s', (text, expected) => {
  expect(supplyPrompt(text)).toStrictEqual(expected)
  expect(supplyPrompt(text)).toStrictEqual(expected)
})

test.each(['0.001 g', '500 mg', '0.000001 kg', '10 units', '1 piece'])('PUR-01,08 retains exact quantity %s', quantity => {
  expect(supplyPrompt(issued.replace('0.5 g', quantity))?.quantity).toBe(quantity)
})

test.each([
  received + ' at CAF', received + ' then post', received + ' and pay', received.replace('BAK', 'A'),
  received.replace('10 kg', '10.1 pieces'), issued.replace('0.5 g', '0.0001 g'), issued.replace('0.5 g', '0.1 mg'),
  issued.replace('0.5 g', '0 g'), issued.replace('0.5 g', '10 ml'), issued.replace('0.5 g', '100001 kg'),
  issued.replace('trial', 'tr\u200bial'), issued + '\nand approve', matched + ' plus fees', matched + ' save',
  'Match a supplier invoice and attach image.png', 'Show delivery evidence ../local', 'Show delivery DN-01',
  'Reconcile trial with password secret', 'Reconcile trial Run-01 because safe', 'Approve all unbilled deliveries',
  'Show site stock at', 'Set purchase defaults for', 'Calculate gross pick for 2.2 units of PKG-1',
])('PUR-08 invalid or private requests stay off all proposal and model routes: %s', text => {
  expect(supplyPrompt(text)).toBeUndefined()
  expect(localOperation(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  for (const path of ['', '/batch', '/menu', '/recipe', '/hold', '/order']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test('PUR-08 legacy stock, accounting and procurement keep their own commands', () => {
  expect(localOperation('Issue 50 g of Wheat flour because trial bake')?.id).toBe('materials.issue')
  expect(localOperation('Receive 2 kg of ING-0001')?.id).toBe('receipt')
  expect(localOperation('Receive invoice for PO-4')?.id).toBe('procurement.receive')
  expect(localOperation('Show the opening trial balance')?.id).toBe('books.trial')
})

const restricted: StaffScope = { blocked: false, review: [], materialReceipt: false, dispatch: true, productReceipt: false }

function checkAccess(role: StaffRole, scope: StaffScope | null, allowed: boolean) {
  const help = assistantLibrary(role, 0, false, scope).flatMap(group => group.rows.map(row => row.text))
  for (const { text } of prompts) {
    expect(help.includes(text), text).toBe(allowed)
    if (allowed) expect(checkRoute('', text, role, scope)).toEqual({ destination: 'inventory' })
    else expect(() => checkRoute('', text, role, scope)).toThrow(/account/)
  }
}

test.each(staffRoles)('PUR-08 inventory prompts and help apply duties within the %s role ceiling', role => {
  const production = role === 'admin' || role === 'chef' || role === 'executive-chef'
  checkAccess(role, null, production)
  if (role === 'admin') return
  checkAccess(role, restricted, false)
  checkAccess(role, { ...restricted, materialReceipt: true }, production)
  checkAccess(role, { ...restricted, materialReceipt: true, blocked: true }, false)
})

test.each([true, false])('PUR-08 no provider, evidence access or stock change on routing, configured %s', async enabled => {
  const supply = { read: vi.fn(), save: vi.fn(), file: vi.fn() }
  const store = { ...counterFixture(), today: vi.fn(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() }, supply }
  const model = { baseUrl: 'http://localhost:4000', model: 'default' }
  const app = buildSignedInApp(store, enabled ? model : undefined)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close() })
  const ask = (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt } })
  for (const { text } of prompts) expect((await ask(text)).json()).toEqual({ task: 'inventory' })
  expect((await ask('Show delivery evidence DN-01 and upload it')).statusCode).toBe(422)
  for (const operation of [...Object.values(supply), fetch, store.checkout, store.today]) expect(operation).not.toHaveBeenCalled()
})
