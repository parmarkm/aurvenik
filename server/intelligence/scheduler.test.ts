import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { startScheduler } from './scheduler'

const intervalMs = 60_000
const midnight = new Date('2026-12-19T23:59:00+05:30')

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(midnight)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function pendingRun() {
  let finish!: () => void
  const task = new Promise<void>(resolve => { finish = resolve })
  return { finish, task }
}

test('checks immediately and reports completion time and due time as UTC across midnight', async () => {
  const run = vi.fn(async () => {})
  const timer = vi.spyOn(globalThis, 'setTimeout')
  const worker = startScheduler(run, intervalMs, vi.fn(), () => new Date(midnight))
  expect(run).toHaveBeenCalledOnce()
  expect(worker.status()).toEqual({ state: 'starting', intervalMs })
  await vi.advanceTimersByTimeAsync(0)
  expect(worker.status()).toEqual({
    intervalMs, state: 'ready', lastSuccess: '2026-12-19T18:29:00.000Z', nextCheck: '2026-12-19T18:30:00.000Z',
  })
  expect(timer.mock.results[0].value.hasRef()).toBe(false)
  const snapshot = worker.status()
  snapshot.state = 'stopped'
  await vi.advanceTimersByTimeAsync(intervalMs)
  expect(run).toHaveBeenCalledTimes(2)
  await worker.stop()
  expect(vi.getTimerCount()).toBe(0)
  await vi.advanceTimersByTimeAsync(intervalMs)
  expect(run).toHaveBeenCalledTimes(2)
})

test('a long check never overlaps another and starts the next interval on completion', async () => {
  const { finish, task } = pendingRun()
  const run = vi.fn(async () => {}).mockResolvedValueOnce().mockReturnValueOnce(task)
  const worker = startScheduler(run, intervalMs, vi.fn())
  await vi.advanceTimersByTimeAsync(3 * intervalMs)
  expect(run).toHaveBeenCalledTimes(2)
  expect(worker.status()).toEqual({ state: 'checking', intervalMs, lastSuccess: '2026-12-19T18:29:00.000Z' })
  finish()
  await vi.advanceTimersByTimeAsync(intervalMs - 1)
  expect(run).toHaveBeenCalledTimes(2)
  expect(worker.status().nextCheck).toBe('2026-12-19T18:33:00.000Z')
  await vi.advanceTimersByTimeAsync(1)
  expect(run).toHaveBeenCalledTimes(3)
  await worker.stop()
})

test('failure preserves the last success and retries even when error reporting fails', async () => {
  const run = vi.fn(async () => {}).mockResolvedValueOnce().mockRejectedValueOnce(new Error('read failed'))
  const warn = vi.fn(() => { throw new Error('warning failed') })
  const worker = startScheduler(run, intervalMs, warn)
  await vi.advanceTimersByTimeAsync(intervalMs)
  expect(worker.status()).toEqual({
    state: 'failed', intervalMs, lastSuccess: '2026-12-19T18:29:00.000Z', nextCheck: '2026-12-19T18:31:00.000Z',
  })
  expect(warn).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(intervalMs)
  expect(worker.status()).toMatchObject({ state: 'ready', lastSuccess: '2026-12-19T18:31:00.000Z' })
  await worker.stop()
})

test('a synchronous failure at startup leaves no success time and does not leak failure details', async () => {
  const warn = vi.fn()
  const worker = startScheduler(() => { throw new Error('private') }, intervalMs, warn)
  await vi.advanceTimersByTimeAsync(0)
  expect(worker.status()).toEqual({ state: 'failed', intervalMs, nextCheck: '2026-12-19T18:30:00.000Z' })
  expect(warn).toHaveBeenCalledWith()
  await worker.stop()
})

test('all stop callers wait for an active check without scheduling another', async () => {
  const { finish, task } = pendingRun()
  const run = vi.fn(() => task)
  const worker = startScheduler(run, intervalMs, vi.fn())
  const stopped = vi.fn()
  const shutdown = Promise.all([worker.stop(), worker.stop()]).then(stopped)
  await vi.advanceTimersByTimeAsync(intervalMs)
  expect(stopped).not.toHaveBeenCalled()
  finish()
  await shutdown
  expect(worker.status()).toEqual({ state: 'stopped', intervalMs, lastSuccess: '2026-12-19T18:30:00.000Z' })
  expect(vi.getTimerCount()).toBe(0)
  await vi.advanceTimersByTimeAsync(intervalMs)
  expect(run).toHaveBeenCalledOnce()
})

test.each([0, -1, 0.5, NaN, Infinity, 2_147_483_648])('rejects unsafe intervals (%s ms)', delay => {
  const run = vi.fn(async () => {})
  expect(() => startScheduler(run, delay, vi.fn())).toThrow(RangeError)
  expect(run).not.toHaveBeenCalled()
})
