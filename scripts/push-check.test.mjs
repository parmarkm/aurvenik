import { test } from 'node:test'
import { deepEqual, throws } from 'node:assert/strict'
import { pushBases, verifyPush } from './push-check.mjs'

const zero = '0'.repeat(40)
const head = 'a'.repeat(40)
const base = 'b'.repeat(40)
const next = 'c'.repeat(40)
const branch = remote => 'HEAD ' + head + ' refs/heads/main ' + remote
const push = branch(base)
const clean = () => false
const current = () => head

test('a new branch checks protected versions and an existing branch also checks its remote tip', () => {
  deepEqual(pushBases(branch(zero), head), [''])
  const calls = []
  verifyPush([push, branch(zero), branch(next), push].join('\n'), current, clean, ref => calls.push(ref))
  deepEqual(calls, [base, next])
})

test('tag and deletion lines never replace a branch comparison', () => {
  const tag = 'refs/tags/v1 ' + head + ' refs/tags/v1 ' + zero
  const deletion = '(delete) ' + zero + ' refs/heads/old ' + base
  deepEqual(pushBases([tag, deletion].join('\n'), head), [])
  deepEqual(pushBases([tag, deletion, push].join('\r\n'), head), [base])
})

test('refuses invalid input, a different checkout and dirty files', () => {
  throws(() => pushBases('missing fields', head), /Invalid/)
  throws(() => pushBases(push, next), /Check out/)
  throws(() => verifyPush(push, current, () => true, () => {}), /clean checkout/)
})

test('a failed check or a mid-run change stops publication', () => {
  throws(() => verifyPush(push, current, clean, () => { throw new Error('broken contract') }), /broken contract/)
  let tip = head
  throws(() => verifyPush(push, () => tip, clean, () => { tip = next }), /changed/)
})
