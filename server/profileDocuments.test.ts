import { createHash, randomUUID, scryptSync } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import type { Fields, ProfileInput } from '../shared/profile'
import { pdfStart, pngStart } from '../shared/profile/documents'
import { buildSignedInApp } from '../tests/fixture-app'
import { buildApp } from './app'
import { openStore } from './store'

const url = '/api/company/documents'
const profile = '/api/company/profile'
const owner = 'fixture-owner'
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEElEQVR4AWJiAAKhdNf/AAAAAP//'
  + 'j9KUcAAAAAZJREFUAwADIQHAHycbpgAAAABJRU5ErkJggg=='
const image = { filename: 'evidence.png', file: pngStart + png }
const sample = { kind: 'Other', title: 'Private evidence', ...image }

async function examplePdf(name: string) {
  return pdfStart + await readFile('docs/10-modules/09-purchasing/examples/' + name + '.pdf', 'base64')
}

async function fixture(dir?: string) {
  const store = await openStore(dir)
  const app = buildSignedInApp(store)
  const close = async () => { await app.close(); await store.close() }
  if (!dir) onTestFinished(close)
  const { id: companyId } = await store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Example Foods Private Limited',
  }, owner)
  const put = (payload: ProfileInput) => app.inject({ method: 'PUT', url: profile, payload })
  function command(revision: number, values: Fields = sample, recordId?: string): ProfileInput {
    const id = randomUUID()
    return { id, companyId, recordId: recordId ?? id, revision, section: 'documents', values }
  }
  return { app, store, put, command, close }
}

async function versions({ put, command }: Awaited<ReturnType<typeof fixture>>) {
  const first = command(0, { ...sample, filename: 'one.pdf', file: await examplePdf('invoice') })
  const second = command(1, { ...first.values, file: await examplePdf('quote') }, first.recordId)
  const [saved, repeated] = await Promise.all([put(first), put(first)])
  expect(saved.statusCode).toBe(200)
  expect(repeated.json()).toEqual(saved.json())
  expect(saved.json().values).not.toHaveProperty('file')
  expect((await put({ ...first, values: second.values })).statusCode).toBe(409)
  const revised = await put(second)
  expect(revised.statusCode).toBe(200)
  return { first, second, saved, revised }
}

test('private document replacement and approval replay keep the exact versions through restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'profile-documents-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const original = await fixture(dir)
  const { first, second, saved, revised } = await versions(original).finally(original.close)
  const reopened = await openStore(dir)
  const app = buildSignedInApp(reopened)
  onTestFinished(async () => { await app.close(); await reopened.close() })
  expect((await app.inject(url)).json()).toEqual([revised.json(), saved.json()])
  expect((await app.inject(profile)).json().records).toEqual([revised.json()])
  for (const input of [first, second]) {
    const result = await app.inject(url + '/' + (input.revision + 1))
    expect(result.json()).toEqual({ file: input.values.file })
    expect(result.headers['cache-control']).toBe('no-store')
  }
  expect(await reopened.company.saveProfile(first, owner)).toEqual(saved.json())
  expect((await reopened.activity.read({ search: 'Company profile updated' })).events).toHaveLength(2)
}, 60_000)

test('invalid attachments and forged references roll back both history and activity', async () => {
  const { app, command, put, store } = await fixture()
  const badPdf = pdfStart + Buffer.from('%PDF-1.7\nnot a PDF\n%%EOF').toString('base64')
  const relatedId = randomUUID()
  const invalid: Fields[] = [
    { file: pngStart + 'YWJj' }, { file: image.file + '#' }, { file: pngStart + Buffer.alloc(524289).toString('base64') },
    { filename: '../file.png' }, { file: badPdf, filename: 'sample.pdf' },
    { relatedId }, { kind: 'Payment QR', relatedId }, { kind: 'Signature', relatedId },
  ]
  for (const fields of invalid) expect((await put(command(0, { ...sample, ...fields }))).statusCode).toBe(400)
  expect((await app.inject(url)).json()).toEqual([])
  expect((await app.inject(url + '/0')).statusCode).toBe(400)
  expect((await app.inject(url + '/1')).statusCode).toBe(404)
  expect((await store.company.profile()).revision).toBe(0)
  expect((await store.activity.read({ search: 'Company profile updated' })).events).toEqual([])
})

test('signatures and payment QRs need matching links and cannot be reassigned when renewed', async () => {
  const { put, command, store } = await fixture()
  const person = { name: 'Asha Rao', din: '12345678', from: '2026-01-01', designation: 'Director', signatory: 'no' }
  const bank = { number: '00123456789', bank: 'Example Bank', holder: 'Example Foods', branch: 'West',
    ifsc: 'TEST0000123', accountType: 'Current', collection: 'no', payment: 'no' }
  const director = await store.company.saveProfile({ ...command(0, person), section: 'directors' }, owner)
  const account = await store.company.saveProfile({ ...command(1, bank), section: 'banks' }, owner)
  const sign = { ...sample, kind: 'Signature', relatedId: director.recordId }
  const qr = { ...sample, kind: 'Payment QR', relatedId: account.recordId }
  expect((await put(command(2, { ...sign, relatedId: account.recordId }))).statusCode).toBe(400)
  expect((await put(command(2, { ...qr, relatedId: director.recordId }))).statusCode).toBe(400)
  const first = command(2, sign)
  expect((await put(first)).statusCode).toBe(200)
  expect((await put(command(3, qr, first.recordId))).statusCode).toBe(400)
  expect((await put(command(3, qr))).statusCode).toBe(200)
  expect((await store.company.documents()).map(x => x.revision)).toEqual([4, 3])
})

test('neither private files nor document metadata are exposed to other accounts or branding', async () => {
  const { put, command, store } = await fixture()
  expect((await put(command(0))).statusCode).toBe(200)
  const salt = Buffer.alloc(16)
  const password = randomUUID()
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const app = buildApp(store, undefined, undefined, { secure: false, accounts: [
    { username: owner, role: 'admin', verifier }, { username: 'sam', role: 'cashier', verifier },
  ] })
  onTestFinished(() => app.close())
  const auth = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username: 'sam', password } })
  const headers = { cookie: String(auth.headers['set-cookie']).split(';')[0] }
  for (const path of [url, url + '/1', profile]) {
    expect((await app.inject(path)).statusCode).toBe(401)
    expect((await app.inject({ url: path, headers })).statusCode).toBe(403)
    expect((await app.inject({ method: 'HEAD', url: path, headers })).statusCode).toBe(403)
  }
  const digest = createHash('sha256').update(Buffer.from(png, 'base64')).digest('hex')
  expect(await store.logos.has(digest)).toBe(false)
  const { events } = await store.activity.read({ search: 'Company profile updated' })
  expect(events).toHaveLength(1)
  for (const content of [sample.title, sample.filename, png]) expect(JSON.stringify(events)).not.toContain(content)
})
