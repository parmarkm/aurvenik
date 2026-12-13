import type { SalesAnswer } from './productSales'

export type AssistantTask = 'order' | 'menu' | 'hold' | 'recipe'
export type AssistantAnswer = SalesAnswer | { task: AssistantTask }
