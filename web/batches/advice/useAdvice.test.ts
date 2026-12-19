import { afterEach, expect, test, vi } from 'vitest'
import type { AdviceBook } from '../../../shared/advice/types'
import { getAdvice } from '../../api/advice'
import { readSnapshot } from './useAdvice'

vi.mock('../../api/advice', () => ({ getAdvice: vi.fn() }))
afterEach(() => { vi.resetAllMocks() })

function response(...names: string[]) {
  const rows = names.map((name, i) => ({ productId: String(i), name }))
  vi.mocked(getAdvice).mockResolvedValueOnce({ rows } as AdviceBook)
}

test('the initial scenario is attached only after a unique match, even when target is zero', async () => {
  response('Bread', 'Cake')
  response('Bread', 'Cake')
  const snapshot = await readSnapshot('cake', 0)
  expect(getAdvice).toHaveBeenCalledTimes(2)
  expect(getAdvice).toHaveBeenLastCalledWith({ productId: '1', target: 0 })
  expect(snapshot.scenario).toEqual({ productId: '1', target: 0 })
})

test('an unknown, ambiguous or missing product name cannot shift the target to another product', async () => {
  response('Bread')
  response('Cake', 'Cake')
  response('Bread')
  expect((await readSnapshot('Cake', 7)).selected).toBeUndefined()
  expect((await readSnapshot('Cake', 7)).selected).toBeUndefined()
  expect((await readSnapshot(undefined, 7)).scenario).toBeUndefined()
  expect(vi.mocked(getAdvice).mock.calls).toEqual([[undefined], [undefined], [undefined]])
})

test('renaming a product between the first and second reads invalidates the response', async () => {
  response('Bread')
  response('Cake')
  await expect(readSnapshot('Bread', 12)).rejects.toThrow('Product changed')
})

test('changing products or returning to the forecast clears the original prompt target', async () => {
  response('Bread', 'Cake')
  response('Bread', 'Cake')
  response('Bread', 'Cake')
  expect((await readSnapshot('Bread', 7, '1')).scenario).toBeUndefined()
  expect((await readSnapshot('Bread', 7, '0')).scenario).toBeUndefined()
  const scenario = { productId: '1', target: 4 }
  expect((await readSnapshot('Bread', 7, '1', scenario)).scenario).toEqual(scenario)
  expect(vi.mocked(getAdvice).mock.calls).toEqual([[undefined], [undefined], [scenario]])
})
