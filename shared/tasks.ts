import type { SalesAnswer } from './productSales'

export type AssistantTask = 'order' | 'menu' | 'hold' | 'recipe' | 'batch' | 'branding'
export type AssistantAnswer = SalesAnswer | { task: AssistantTask }
