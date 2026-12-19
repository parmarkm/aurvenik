import { expect, test } from 'vitest'
import { directors, termStatus } from './profile/directors'

const person = { name: 'Asha Rao', din: '00123456', designation: 'Director', from: '2022-01-01', signatory: 'no' }

test.each([
  { din: '1234567' }, { din: '123x5678' }, { from: '2026-13-02' }, { resigned: person.from },
  { scope: 'Payment' }, { signatory: 'yes' }, { staff: 'name with space' },
])('rejects invalid director details %j', change => {
  expect(directors.safeParse({ ...person, ...change }).success).toBe(false)
})

test('appointment is inclusive and resignation ends the term that day', () => {
  const saved = directors.parse({ ...person, resigned: '2025-05-02' })
  expect(saved.din).toEqual(person.din)
  expect(termStatus(saved, '2021-12-31')).toBe('Upcoming')
  expect(termStatus(saved, person.from)).toBe('Current')
  expect(termStatus(saved, '2025-05-02')).toBe('Former')
})
