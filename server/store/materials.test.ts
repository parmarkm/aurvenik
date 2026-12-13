import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { askAssistant } from '../assistant'
import { defaultSettings } from '../../shared/settings'
import { ingredientRequirements } from '../../shared/materials'
import { openStore } from './index'

test('a retried receipt contributes once and material kinds and unknown ingredients stay distinct', async () => {
  const store = await openStore()
  try {
    const input = { operationId: randomUUID(), kind: 'ingredient', name: 'Wheat flour', quantity: 500 } as const
    const save = () => store.materials.receive(input, 'chef')
    const [original, retry] = await Promise.all([save(), save()])
    expect(original).toMatchObject({ ...input, receivedBy: 'chef' })
    expect(retry).toEqual(original)
    await expect(store.materials.receive({ ...input, quantity: 800 }, 'chef')).rejects.toMatchObject({ statusCode: 409 })
    await store.materials.receive({ ...input, operationId: randomUUID(), name: 'wheat FLOUR', quantity: 50 }, 'chef')
    await store.materials.receive({ ...input, operationId: randomUUID(), kind: 'packaging', quantity: 100 }, 'chef')
    const totals = await store.materials.totals()
    expect(totals).toMatchObject([{ kind: 'ingredient', quantity: 550 }, { kind: 'packaging', quantity: 100 }])
    expect(ingredientRequirements([{ name: 'WHEAT FLOUR', grams: 450 }, { name: 'Salt', grams: 10 }], 8, 10, totals))
      .toEqual([{ name: 'WHEAT FLOUR', required: 563, recorded: 550, gap: 13 },
        { name: 'Salt', required: 13, recorded: undefined, gap: undefined }])
  } finally { await store.close() }
}, 30_000)

test('explicit receipt prompts select the manual workspace without calling the model', async () => {
  const unused = async () => { throw new Error('Unexpected sales lookup') }
  for (const prompt of ['Receive 2000 g of Wheat flour', 'Receive 100 units of Bread bags']) {
    await expect(askAssistant(prompt, unused, defaultSettings.ai)).resolves.toEqual({ task: 'materials' })
  }
})
