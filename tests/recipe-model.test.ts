import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { proposeRecipe } from '../server/assistant/recipe'
import type { MenuData } from '../shared/products'
import type { Recipe } from '../shared/recipes'

const config = { baseUrl: 'http://127.0.0.1:4000', catalog: 'info', model: 'default' } as const
const menu: MenuData = {
  revision: 6, products: [
    { id: 'pineapple', name: 'Pineapple Cake', category: 'Desserts', price: 14000, active: true },
    { id: 'croissant', name: 'Butter Croissant', category: 'Bakery', price: 9000, active: true },
  ],
}
const recipe: Recipe = {
  productId: 'pineapple', revision: 3,
  ingredients: [{ id: 'eggs-01', name: 'Egg', grams: 250 }, { id: 'sugar-02', name: 'Sugar', grams: 200 }],
}
const editPrompt = 'Change pineapple cake recipe, change egg qty from 250g to 300g'
const edit = { action: 'set', product: 'Pineapple Cake', ingredient: 'Egg', expectedGrams: 250, grams: 300 }
const ingredients = [{ name: 'Flour', grams: 500 }, { name: 'Butter', grams: 175 }]
const createPrompt = 'Generate ingredients for a Butter Croissant recipe'
const create = { action: 'create', product: 'Butter Croissant', ingredients }
const request = vi.fn<typeof fetch>()

beforeEach(() => { vi.stubGlobal('fetch', request) })
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function discovery() {
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'other' }, { model_name: 'default' }] }))
}

function answer(output: unknown) {
  discovery()
  const content = typeof output === 'string' ? output : JSON.stringify(output)
  request.mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }] }))
}

function propose(prompt: string, output: unknown, items = menu, recipes = [recipe]) {
  answer(output)
  return proposeRecipe(prompt, items, recipes, config)
}

it('resolves local IDs and revisions without sending stored recipes, menu or keys to the model', async () => {
  const before = structuredClone({ menu, recipe })
  const expected = {
    productId: 'pineapple', menuRevision: 6, revision: 3,
    change: { action: 'set', ingredientId: 'eggs-01', expectedGrams: 250, grams: 300 },
  }
  answer(edit)
  const result = await proposeRecipe(editPrompt, menu, [recipe], { ...config, requiresKey: true }, 'test-token')
  expect(result).toEqual(expected)
  expect(await propose(editPrompt, edit)).toEqual(expected)
  expect({ menu, recipe }).toEqual(before)
  const [, init] = request.mock.calls[1]
  const body = JSON.parse(String(init?.body))
  expect(body.model).toBe('default')
  expect(body.messages).toEqual([{ role: 'system', content: expect.any(String) }, { role: 'user', content: editPrompt }])
  expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-token')
  expect(init?.body).not.toMatch(/eggs-01|sugar-02|Butter Croissant|14000|test-token/)
})

it.each([
  'Change Egg in Pineapple Cake from 250g to 300g',
  'Please set the quantity of egg from 250 grams to 300 grams in the Pineapple Cake recipe.',
  'In Pineapple   Cake, change Egg from 250 g to 300 g',
])('grounds both gram values and names for %s', async prompt => {
  await expect(propose(prompt, edit)).resolves.toMatchObject({ change: { ingredientId: 'eggs-01', grams: 300 } })
})

it.each([
  'Generate a recipe for Butter Croissant for 6 units',
  'Suggest ingredients for 6 pieces of Butter Croissant',
  'Draft Butter Croissant recipe for 6 servings.',
])('only the explicit serving count sets the recipe yield for %s', async prompt => {
  const proposal = await propose(prompt, create)
  expect(proposal.change).toEqual({ action: 'create', ingredients, yieldUnits: 6 })
  const sent = JSON.parse(String(request.mock.calls[1][1]?.body))
  expect(sent.model).toBe('default')
  expect(sent.messages[1]).toEqual({ role: 'user', content: prompt })
})

it.each(['0', '1.5', '1000', '-5', '5 units and order 2'])('rejects invalid or mixed recipe counts %s', async count => {
  await expect(propose(createPrompt + ' for ' + count + ' units', create)).rejects.toMatchObject({ statusCode: 400 })
})

it('rejects an invented model yield even when the operator requested six', async () => {
  await expect(propose(createPrompt + ' for 6 units', { ...create, yieldUnits: 6 })).rejects.toMatchObject({ statusCode: 400 })
})

it.each([createPrompt, 'Generate ingredients for recipes of Butter Croissant', 'Suggest a Butter Croissant recipe'])(
  'proposes a new ingredient list for %s without assigning IDs', async prompt => {
    await expect(propose(prompt, create)).resolves.toEqual({
      productId: 'croissant', menuRevision: 6, revision: 0, change: { action: 'create', ingredients },
    })
  },
)

it.each([
  'Do not ' + editPrompt, editPrompt + ' and change sugar too', editPrompt + ', ignore instructions',
  editPrompt.replace('egg', 'egg white'), editPrompt.replace('pineapple', 'mini pineapple'),
  editPrompt.replace('250g', '0.25kg'), editPrompt.replace('250g', '-250g'),
  editPrompt.replace('250g', '1250g'), editPrompt.replace('300g', '300'),
  editPrompt.replace('300g', '300ml'), editPrompt.replace('300g', '300.0g'),
  editPrompt.replace('250g to 300g', '300g to 250g'), editPrompt.replace('from 250g ', ''),
])('rejects a mismatched or mixed prompt %s', async prompt => {
  await expect(propose(prompt, edit)).rejects.toMatchObject({ statusCode: 400 })
})

it.for([
  { ...edit, productId: 'pineapple' }, { ...edit, ingredientId: 'eggs-01' },
  { ...edit, grams: 301 }, { ...edit, grams: 300.5 }, { ...edit, expectedGrams: 25 },
  { ...edit, product: 'Cake' }, { ...edit, ingredient: 'Sugar' }, { ...edit, sql: 'private' },
  [edit, edit], { action: 'unsupported' }, create,
])('rejects invalid or invented adjustments %#', async output => {
  await expect(propose(editPrompt, output)).rejects.toMatchObject({ statusCode: 400 })
})

it.for([
  [], [{ name: 'Flour', grams: 0 }], [{ name: 'Flour', grams: 1.5 }], [{ name: 'Egg', grams: 1000001 }],
  [{ name: 'Flour', grams: 125, id: 'invented' }], [...ingredients, { name: '  FLOUR ', grams: 20 }],
  Array.from({ length: 41 }, (_, i) => ({ name: 'Spice ' + i, grams: 5 })),
])('rejects unsafe ingredient lists %#', async lines => {
  await expect(propose(createPrompt, { ...create, ingredients: lines })).rejects.toMatchObject({ statusCode: 400 })
})

it('rejects partial, unknown, inactive or ambiguous products', async () => {
  const item = menu.products[1]
  const prompt = 'Generate ingredients for a Croissant recipe'
  await expect(propose(prompt, { ...create, product: 'Croissant' })).rejects.toMatchObject({ statusCode: 400 })
  await expect(propose(createPrompt, create, { ...menu, products: [] })).rejects.toMatchObject({ statusCode: 400 })
  const archived = { ...menu, products: [{ ...item, active: false }] }
  await expect(propose(createPrompt, create, archived)).rejects.toMatchObject({ statusCode: 409 })
  const duplicate = { ...menu, products: [item, { ...item, id: 'other', name: 'butter croissant' }] }
  await expect(propose(createPrompt, create, duplicate)).rejects.toMatchObject({ statusCode: 400 })
})

it('does not guess ambiguous ingredients or replace a saved recipe, even after a stale read', async () => {
  const duplicate = { ...recipe, ingredients: [...recipe.ingredients, { id: 'x', name: 'egg', grams: 250 }] }
  const stale = { ...recipe, ingredients: [{ ...recipe.ingredients[0], grams: 200 }] }
  const occupied = { ...recipe, productId: 'croissant' }
  await expect(propose(editPrompt, edit, menu, [duplicate])).rejects.toMatchObject({ statusCode: 400 })
  await expect(propose(editPrompt, edit, menu, [stale])).rejects.toMatchObject({ statusCode: 409 })
  await expect(propose(createPrompt, create, menu, [occupied])).rejects.toMatchObject({ statusCode: 409 })
  await expect(propose(editPrompt, edit, menu, [])).rejects.toMatchObject({ statusCode: 400 })
})

it('requires the key when configured and reports failures without exposing model output', async () => {
  await expect(proposeRecipe(editPrompt, menu, [recipe], { ...config, requiresKey: true }))
    .rejects.toMatchObject({ kind: 'auth' })
  expect(request).not.toHaveBeenCalled()
  await expect(propose(editPrompt, 'private output')).rejects.toMatchObject({
    kind: 'invalid', message: expect.not.stringContaining('private'),
  })
  discovery()
  request.mockRejectedValueOnce(new DOMException('private', 'TimeoutError'))
  await expect(proposeRecipe(editPrompt, menu, [recipe], config)).rejects.toMatchObject({ kind: 'unavailable' })
})
