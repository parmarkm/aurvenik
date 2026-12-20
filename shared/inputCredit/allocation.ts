import { taxSum, type TaxComponents } from '../../modules/tax/index'
import { buckets, type Amounts, type Balance, type Bucket, type CreditState, type Distribution } from './types'

const heads = ['cgst', 'sgst', 'utgst', 'igst', 'cess'] as const
const paise = (amount: number) => Number.isSafeInteger(amount) && amount >= 0

function requireTotal(tax: number, components: TaxComponents) {
  if (taxSum(components) !== tax) throw new RangeError('Input tax components must equal the supplier line tax.')
}

export function checkBalance(balance: Balance) {
  const { tax, components, breakdown } = balance
  if (!paise(tax) || buckets.some(k => !paise(balance[k])) || buckets.reduce((n, k) => n + balance[k], 0) !== tax) {
    throw new RangeError('Input credit must reconcile to the line in whole paise.')
  }
  if (!components && !breakdown) return
  if (!components || !breakdown) throw new RangeError('Check the input tax breakdown.')
  requireTotal(tax, components)
  for (const key of buckets) requireTotal(balance[key], breakdown[key])
  for (const head of heads) {
    if (components[head] !== buckets.reduce((n, k) => n + breakdown[k][head], 0)) {
      throw new RangeError('Check the input tax component balances.')
    }
  }
}

// Divide the remaining paise in fixed order. Each share rounds half up, with
// any residual left for the following entries. Smaller totals cannot grow a share.
function split<K extends string>(amount: number, weights: Record<K, number>, keys: readonly K[]) {
  let remaining = BigInt(amount)
  let weight = keys.reduce((n, key) => n + BigInt(weights[key]), 0n)
  const result = {} as Record<K, number>
  for (const key of keys) {
    const value = BigInt(weights[key])
    const part = weight ? (remaining * value + weight / 2n) / weight : 0n
    result[key] = Number(part)
    remaining -= part
    weight -= value
  }
  return result
}

function distribute(amounts: Amounts, portion: (key: Bucket) => TaxComponents) {
  const breakdown = {} as Distribution
  const components = { cgst: 0, sgst: 0, utgst: 0, igst: 0, cess: 0 }
  for (const key of buckets) {
    const row = split(amounts[key], portion(key), heads)
    breakdown[key] = row
    for (const head of heads) components[head] += row[head]
  }
  return { components, breakdown }
}

export function initialCredit(tax: number, components?: TaxComponents): CreditState {
  if (!paise(tax)) throw new RangeError('Enter actual input tax in non-negative whole paise.')
  const balance = { tax, pending: tax, eligible: 0, claimed: 0, reversed: 0, blocked: 0 }
  if (!components) return balance
  requireTotal(tax, components)
  const { igst, cgst, sgst, utgst } = components
  if ((igst && (cgst || sgst || utgst)) || (sgst && utgst)) {
    throw new RangeError('Review conflicting supplier tax components.')
  }
  return { ...balance, ...distribute(balance, () => components) }
}

export function transfer(balance: Balance, from: Bucket, to: Bucket, amount: number): Balance {
  if (amount > balance[from]) throw new RangeError('Amount exceeds ' + from + ' input tax on this line.')
  const next = { ...balance, [from]: balance[from] - amount, [to]: balance[to] + amount }
  if (!balance.breakdown) return next
  const parts = balance.breakdown
  const debit = { ...parts[from] }, credit = { ...parts[to] }
  const moved = split(amount, debit, heads)
  for (const head of heads) {
    debit[head] -= moved[head]
    credit[head] += moved[head]
  }
  return { ...next, breakdown: { ...parts, [from]: debit, [to]: credit } }
}

// The inventory owner supplies the remaining tax after its cumulative return.
// Allocate that exact amount, never an inferred rate or a second gross credit.
export function reduceCredit(state: CreditState, newTax: number): CreditState {
  checkBalance(state)
  if (!paise(newTax) || newTax > state.tax) throw new RangeError('Review the remaining line tax after the return.')
  if (newTax === state.tax) return state
  const { review, basis, ...current } = state
  const original = basis ?? current
  if (basis) checkBalance(basis)
  const amounts = split(newTax, original, buckets)
  const { breakdown } = original
  const parts = breakdown ? distribute(amounts, key => breakdown[key]) : {}
  return { ...amounts, tax: newTax, ...parts, basis: original, ...(review && { review }) }
}
