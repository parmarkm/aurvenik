import { z } from 'zod'

export const evaluationId = z.enum(['order', 'correct', 'sales', 'products', 'menu', 'hold', 'receipt', 'recipe'])
export type EvaluationId = z.infer<typeof evaluationId>
export type EvaluationResult = { id: EvaluationId; passed: boolean; detail: string }
type Evaluation = { id: EvaluationId; title: string; prompt: string; expected: string }

export const evaluations: Evaluation[] = [
  {
    id: 'order', title: 'Take an order',
    prompt: 'Two cappuccinos and one sourdough loaf, takeaway.',
    expected: 'Takeaway · 2 cappuccinos and 1 loaf · ₹300',
  },
  {
    id: 'correct', title: 'Correct a quantity',
    prompt: 'Make that one cappuccino.',
    expected: 'Takeaway · 1 cappuccino and 1 loaf · ₹180',
  },
  {
    id: 'sales', title: 'Daily sales',
    prompt: 'Tell me the total sales today.',
    expected: '1 completed sale · ₹180',
  },
  {
    id: 'products', title: 'Sales by product',
    prompt: 'Give me the product by sales for today.',
    expected: 'Cappuccino ₹120 · Sourdough Loaf ₹60',
  },
  {
    id: 'menu', title: 'Change a price',
    prompt: 'Set Cappuccino to ₹130.25',
    expected: 'Cappuccino · ₹120 to ₹130.25',
  },
  {
    id: 'hold', title: 'Hold an order',
    prompt: 'Hold this order as Table 7',
    expected: 'Hold the unpaid order as Table 7',
  },
  {
    id: 'receipt', title: 'Find a receipt',
    prompt: 'Show receipt #0001',
    expected: 'Receipt #0001 · Takeaway · ₹180',
  },
  {
    id: 'recipe', title: 'Adjust a recipe',
    prompt: 'Change Pineapple Cake recipe, change egg qty from 250g to 300g',
    expected: 'Pineapple Cake · Egg from 250 g to 300 g',
  },
]
