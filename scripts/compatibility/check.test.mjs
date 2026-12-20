import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compile } from './program.mjs'
import { identicalTree } from './identical.mjs'
import { check } from './check.mjs'
import { commit } from './source.mjs'

// Exercise both trees in one compilation, including aliases and a deliberately
// unchanged consumer of a service replaced behind its original facade.
const previous = new Map([
  ['modules/menu.ts', 'export function price(id: string) { return id.length }'],
  ['web/cart.ts', "import { price } from '../modules/menu'; export const total: number = price('bread')"],
  ['shared/old.ts', 'export const removed = true'],
  ['shared/contracts.ts', `
    export type Item = { id: string }
    export interface Stock { available: number }
    export type Result<T extends string> = { value: T }
    export type Stable<T extends string> = { tag: T }
    export type Status = 'waiting' | 'ready'
    export class Handler {}
    export function handle(value: number) { return String(value) }
    export const answer = 42
  `],
  ['shared/facade.ts', "export { Handler } from './contracts'"],
  ['server/store/rows.ts', `
    function pgTable() { return {} }
    export const row = pgTable()
    export const operation = 1
  `],
])

const current = new Map([
  ['modules/menu.ts', "export { price } from './new'"],
  ['modules/new.ts', 'export function price(id: string | number) { return Number(id) }'],
  ['web/cart.ts', previous.get('web/cart.ts')],
  ['shared/contracts.ts', `
    export type Item = { id: string, optional?: boolean }
    export interface Stock { available: string }
    export type Result<T extends string> = { value: number, kind: T }
    export type Stable<U extends string> = { tag: U }
    export type Status = 'ready'
    export class Handler {}
    export function handle(value: 1) { return String(value) }
    export const answer: any = 42
    export const extra = 0
  `],
  ['shared/facade.ts', "export type { Handler } from './contracts'"],
  ['server/store/rows.ts', 'export const replacement = 1'],
])

const result = check(previous, current, { migrateTables: true })
const messages = result.errors.join('\n')

test('a compatible service substitution, optional properties and generic renames pass', () => {
  assert.doesNotMatch(messages, /menu|cart|#Item|#Stable/)
})

test('deleting a public path or removing a runtime export fails', () => {
  assert.match(messages, /old.ts#removed — removed export/)
  assert.match(messages, /facade.ts#Handler — removed runtime value/)
})

test('changing types, a generic, a callable or replacing a contract with any fails', () => {
  for (const name of ['Stock', 'Result', 'Status', 'handle', 'answer']) {
    assert.match(messages, new RegExp('#' + name + ' — incompatible'))
  }
})

test('the table migration keeps operations protected', () => {
  assert.equal(result.privateTables, 1)
  assert.match(messages, /rows.ts#operation — removed export/)
  assert.equal(result.errors.length, 8)
})

test('missing Git history fails closed', () => {
  assert.throws(() => commit('0000000000000000000000000000000000000000'), /Fetch full Git history/)
})

test('unchanged re-exports require identical transitive types to establish source identity', () => {
  const old = new Map([
    ['shared/types.ts', "export type Amount = number"],
    ['shared/contract.ts', "export type { Amount } from './types'"],
    ['shared/change.ts', "import type { Amount } from './contract'; export const price = (n: Amount) => n"],
    ['shared/same.ts', "export const keep = true"],
  ])
  const changed = new Map(old).set('shared/types.ts', 'export type Amount = string')
  const program = compile(old, changed)
  assert.ok(identicalTree(program, 'shared/same.ts'))
  assert.equal(identicalTree(program, 'shared/change.ts'), false)
  assert.match(check(old, changed).errors.join(), /change.ts#price — incompatible/)
})
