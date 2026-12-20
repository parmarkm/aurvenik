import { expect, test } from 'vitest'
import { fixture, start } from '../../tests/trialFixture'
import { observation } from './ObservationForm'
import { costs } from './Costs'
import { latestSheets } from './worksheets'
import { firstRun, initialTab, trialDate } from './model'

function data(values: Record<string, string>) {
  const form = new FormData()
  Object.entries(values).forEach(([key, value]) => form.set(key, value))
  return form
}

test('RCP-08 never substitutes a programme target, blank or time for a measured zero', () => {
  const form = data({ actual: '0', result: 'Recorded', 'read:Probe °C': '0', programmeId: 'stage:heat' })
  const initial = observation(form, 'process', 'heat')
  expect(initial).toMatchObject({
    stepId: 'heat', actual: '0', measured: { 'Probe °C': '0' }, programmeId: 'stage:heat', elapsedSeconds: undefined,
  })
  form.set('elapsedSeconds', '0')
  expect(observation(form, 'process', 'heat').elapsedSeconds).toBe(0)
  expect(initial.elapsedSeconds).toBeUndefined()
  const failure = data({ safety: 'on', result: 'Critical failure', temperature: '12 °C', time: '10 min' })
  expect(observation(failure, 'lots')).toMatchObject({ result: 'Critical failure', safety: { lots: false } })
})

test('RCP-08 worksheet instances retain their own most recent answer without changing earlier readings', () => {
  const values = ['', '-', '0', 'N/A · skipped by design']
  const observations = values.map((value, i) => ({
    id: String(i), at: String(i), operator: 'practice', actual: 'page', result: 'Recorded' as const, section: 'lots' as const,
    worksheet: { instance: i ? String(i) : '1', page: 46, fields: { label: value } },
  }))
  const original = structuredClone(observations)
  expect(latestSheets(observations, 46)).toEqual(new Map([
    ['1', observations[1]], ['2', observations[2]], ['3', observations[3]],
  ]))
  expect(latestSheets(observations, 47).size).toBe(0)
  expect(observations).toEqual(original)
})

test('RCP-08 trial cost input keeps zero price distinct from missing price and accepts no inferred returns', () => {
  const form = data({
    lot: 'L', material0: 'Flour', unit0: 'mg', issued0: '400', returned0: '100', waste0: '50', good: '0',
    rejected: '1', packaging: '0', labour: '45', power: '', basis: 'Measured',
  })
  expect(costs(form)).toMatchObject({
    lots: [{ issued: 400, returned: 100, waste: 50, ratePaise: undefined }], good: 0, packagingPaise: 0, powerPaise: undefined,
  })
  form.set('rate0', '0')
  expect(costs(form).lots[0].ratePaise).toBe(0)
})

test('RCP-07,08,17 ambiguous prompts wait for a batch and site-local dates survive the UTC boundary', () => {
  const t = fixture()
  const first = t.save(start())
  t.save(start())
  expect(firstRun(t.book.runs, { action: 'recordObservation' })).toBeUndefined()
  expect(firstRun(t.book.runs, { action: 'forkTrial', version: 'V001' })).toBe(first.id)
  expect(firstRun(t.book.runs, { action: 'forkTrial', version: 'V001', sku: 'OTHER' })).toBeUndefined()
  expect(initialTab({ action: 'recordObservation', section: 'forms' })).toBe('record')
  expect(trialDate('2026-12-31T23:00:00Z')).toBe('2027-01-01')
})
