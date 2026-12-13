import { z } from 'zod'

export const evaluationId = z.enum([
  'order', 'correct', 'sales', 'products', 'menu', 'hold', 'receipt', 'recipe', 'routing', 'barcode', 'batch', 'kitchen',
])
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
  {
    id: 'routing', title: 'Route an order',
    prompt: 'Add one sourdough loaf',
    expected: 'Ask AI selects Order with AI',
  },
  {
    id: 'barcode', title: 'Assign a barcode',
    prompt: 'Assign barcode 00123456 to Cappuccino',
    expected: 'Cappuccino · 00123456',
  },
  {
    id: 'batch', title: 'Plan a batch',
    prompt: 'Generate a new batch of 10 bread packets, mfg today, exp +7 days, generate barcode and ingredients details',
    expected: '10 Sourdough Loaf packets · Planned today · 7 days',
  },
  {
    id: 'kitchen', title: 'Preview a kitchen ticket',
    prompt: 'Print kitchen ticket for Table 4',
    expected: 'Table 4 · Preview only',
  },
]
