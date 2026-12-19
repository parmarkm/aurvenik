import type { AdviceBook, AdviceReview, AdviceRow, Scenario } from '../../shared/advice/types'
import { request } from '../request'

const path = '/api/production-advice'

export function getAdvice(scenario?: Scenario) {
  return request<AdviceBook>(path, { scenario })
}

export function reviewAdvice(book: AdviceBook, row: AdviceRow, scenario = book.scenario) {
  const body = { productId: row.productId, revision: book.revision, scenario }
  return request<AdviceReview>(path + '/review', body, 'POST', 125_000)
}
