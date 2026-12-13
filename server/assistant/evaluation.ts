import { isDeepStrictEqual as equal } from 'node:util'
import { BasketError, type Basket } from '../../shared/basket'
import { BatchError } from '../../shared/batches'
import { catalog } from '../../shared/catalog'
import type { Sale } from '../../shared/contracts'
import { evaluations, type EvaluationId, type EvaluationResult } from '../../shared/evaluations'
import { MenuError } from '../../shared/products'
import { RecipeError } from '../../shared/recipes'
import type { ModelConfig } from '../../shared/settings'
import { proposeBatch } from './batch'
import { proposeHold } from './hold'
import { askAssistant, askSales, ReceiptLookupError } from './index'
import { proposeOrder } from './order'
import { proposeProduct } from './product'
import { proposeRecipe } from './recipe'
import { ApiFailure } from './transport'

// Every check starts independently from the same fictional shift. The adapters
// receive no persistent store, saved settings, customer information or printer.
const figures = { day: '2026-01-20', count: 1, total: 18000 }
const receipt: Sale = {
  number: 1, operationId: '00000000-0000-4000-8000-000000000001',
  createdAt: '2026-01-20T09:00:00Z', service: 'Takeaway', total: 18000,
  lines: [
    { productId: 'coffee', name: 'Cappuccino', quantity: 1, price: 12000 },
    { productId: 'bread', name: 'Sourdough Loaf', quantity: 1, price: 6000 },
  ],
}
const products = [
  { productId: 'coffee', name: 'Cappuccino', quantity: 1, orders: 1, total: 12000 },
  { productId: 'bread', name: 'Sourdough Loaf', quantity: 1, orders: 1, total: 6000 },
]

function takeaway(cups: number): Basket {
  return {
    service: 'Takeaway',
    items: [{ productId: 'coffee', quantity: cups }, { productId: 'bread', quantity: 1 }],
  }
}

type Input = { prompt: string; config: ModelConfig; key?: string }

async function checkOrder({ prompt, config, key }: Input, correction: boolean) {
  const start: Basket = correction ? takeaway(2) : { service: 'Dine in', items: [] }
  const basket = await proposeOrder(prompt, start, catalog, config, key)
  const total = basket.items.reduce((sum, item) => {
    const product = catalog.find(product => product.id === item.productId)
    return sum + (product?.price ?? 0) * item.quantity
  }, 0)
  return equal(basket, takeaway(correction ? 1 : 2)) && total === (correction ? 18000 : 30000)
}

async function sampleSales() {
  return { ...figures, sales: [structuredClone(receipt)] }
}

async function checkRouting({ prompt, config, key }: Input) {
  const result = await askAssistant(prompt, sampleSales, config, key)
  return equal(result, { task: 'order' })
}

async function checkReport({ prompt, config, key }: Input, report: 'sales' | 'receipt' | 'products') {
  const answer = await askSales(prompt, sampleSales, config, key)
  if (report === 'receipt') return equal(answer, { ...figures, receipt })
  if (report === 'products') return equal(answer, { ...figures, products })
  return equal(answer, figures)
}

function sampleMenu() {
  return { revision: 3, products: catalog.map(item => ({ ...item, active: true })) }
}

async function checkMenu({ prompt, config, key }: Input) {
  const result = await proposeProduct(prompt, sampleMenu().products, config, key)
  return equal(result, { id: 'coffee', name: 'Cappuccino', category: 'Drinks', price: 13025, active: true })
}

async function checkBarcode({ prompt, config, key }: Input) {
  const result = await proposeProduct(prompt, sampleMenu().products, config, key)
  return equal(result, {
    id: 'coffee', name: 'Cappuccino', category: 'Drinks', price: 12000, active: true, barcode: '00123456',
  })
}

async function checkBatch({ prompt, config, key }: Input) {
  const result = await proposeBatch(prompt, sampleMenu(), config, key)
  return equal(result, { productId: 'bread', quantity: 10, days: 7 })
}

async function checkRecipe({ prompt, config, key }: Input) {
  const ingredients = [{ id: 'sample-egg', name: 'Egg', grams: 250 }]
  const recipe = { productId: 'pineapple', revision: 1, ingredients }
  const result = await proposeRecipe(prompt, sampleMenu(), [recipe], config, key)
  return equal(result, {
    productId: 'pineapple', menuRevision: 3, revision: 1,
    change: { action: 'set', ingredientId: 'sample-egg', expectedGrams: 250, grams: 300 },
  })
}

async function check(id: EvaluationId, input: Input) {
  if (id === 'order' || id === 'correct') return checkOrder(input, id === 'correct')
  if (id === 'routing') return checkRouting(input)
  if (id === 'barcode') return checkBarcode(input)
  if (id === 'batch') return checkBatch(input)
  if (id === 'recipe') return checkRecipe(input)
  if (id === 'menu') return checkMenu(input)
  if (id === 'hold' || id === 'kitchen') {
    const result = await proposeHold(input.prompt, input.config, input.key)
    if (id === 'kitchen') return equal(result, { action: 'ticket', label: 'Table 4' })
    return equal(result, { action: 'hold', label: 'Table 7' })
  }
  return checkReport(input, id)
}

function rejectedProposal(error: unknown) {
  return error instanceof BasketError || error instanceof MenuError || error instanceof RecipeError
    || error instanceof ReceiptLookupError || error instanceof BatchError
    || (error instanceof Error && 'statusCode' in error && error.statusCode === 422)
}

export async function evaluate(id: EvaluationId, config: ModelConfig, key?: string): Promise<EvaluationResult> {
  const sample = evaluations.find(entry => entry.id === id)
  if (!sample) throw new ApiFailure('invalid', 'Choose a sample from the list.')
  try {
    const passed = await check(id, { prompt: sample.prompt, config, key })
    const detail = passed ? sample.expected : 'The result did not match the expected sample.'
    return { id, passed, detail }
  } catch (error) {
    if (error instanceof ApiFailure) throw error
    if (!rejectedProposal(error)) throw new ApiFailure('invalid', 'Could not check this sample.')
    return { id, passed: false, detail: 'Aurvenik could not validate the model’s proposed action.' }
  }
}
