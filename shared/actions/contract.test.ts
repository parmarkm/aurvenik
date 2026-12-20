import { expect, test } from 'vitest'
import { register, route } from '../../modules/operations/index'
import { definePack } from './contract'

test('a newly added parser action requires a matching prompt fixture at compile time', () => {
  const parse = (text: string) => ({ action: text === 'Show' ? 'show' as const : 'edit' as const })
  const sample = {
    owner: 'example', workspace: 'Books', localOnly: [],
    routes: [register('example', parse, () => route('books', 'review'))],
    local: [['example.show', 'books', 'admin', 'review', 'Show']],
  } as const
  // @ts-expect-error The example.edit action is missing.
  definePack(sample)
  const complete = definePack({ ...sample, local: [...sample.local, ['example.edit', 'books', 'admin', 'review', 'Edit']] })
  expect(complete.routes[0]('Edit')?.id).toBe('example.edit')
})
