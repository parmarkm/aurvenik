import type { SalesAnswer } from './productSales'

export type AssistantTask = 'order' | 'menu' | 'hold' | 'recipe' | 'batch'
export type AssistantAnswer = SalesAnswer | { task: AssistantTask }
