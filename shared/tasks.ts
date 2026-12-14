import type { AssistantTask } from '../modules/operations/index'
import type { SalesAnswer } from './productSales'

export { allowsTask, type AssistantTask } from '../modules/operations/index'
export type AssistantAnswer = SalesAnswer | { task: AssistantTask }
