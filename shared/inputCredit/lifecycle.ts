import { checkBalance, initialCredit, transfer } from './allocation'
import { creditChangeSchema, type CreditChange, type CreditReview, type CreditState } from './types'

function validateUse(tax: number, { use, eligible }: CreditReview) {
  if (use === 'eligible' && eligible !== tax) throw new RangeError('Enter the full line tax for eligible use.')
  if (use === 'shared' && (!eligible || eligible >= tax)) {
    throw new RangeError('Shared use requires a recoverable amount strictly between zero and the line tax.')
  }
  if ((use === 'pending' || use === 'blocked') && eligible) {
    throw new RangeError('Pending and blocked tax cannot include a recoverable amount.')
  }
}

function assess(state: CreditState, review: CreditReview): CreditState {
  if (state.claimed || state.reversed) throw new RangeError('A claim or reversal already exists. Review its history.')
  const { tax, components } = state
  validateUse(tax, review)
  if (review.eligible && (!components || review.statement !== 'matched' || review.ims !== 'accepted')) {
    throw new RangeError('Recovery requires supplier components, a matching GSTR-2B entry and accepted IMS evidence.')
  }
  const pending = initialCredit(tax, components)
  if (review.use === 'pending') return { ...pending, review }
  const eligible = transfer(pending, 'pending', 'eligible', review.eligible)
  return { ...transfer(eligible, 'pending', 'blocked', eligible.pending), review }
}

function move(state: CreditState, entry: Exclude<CreditChange, CreditReview>): CreditState {
  const { review, ...balance } = state
  delete balance.basis
  if (!balance.components || !review?.eligible || review.statement !== 'matched' || review.ims !== 'accepted') {
    throw new RangeError('Complete the input tax evidence and eligibility review first.')
  }
  const { action, amount } = entry
  if (action === 'reverseITC') return { ...transfer(balance, 'claimed', 'reversed', amount), review }
  const source = action === 'claimITC' ? 'eligible' : 'reversed'
  return { ...transfer(balance, source, 'claimed', amount), review }
}

export function changeCredit(state: CreditState, change: CreditChange): CreditState {
  checkBalance(state)
  if (!state.tax) throw new RangeError('This line has no input tax to review.')
  const parsed = creditChangeSchema.safeParse(change)
  if (!parsed.success) throw new RangeError('Check input tax amounts, reviewer, due date, evidence and reason.')
  const next = parsed.data
  return next.action === 'reviewITC' ? assess(state, next) : move(state, next)
}
