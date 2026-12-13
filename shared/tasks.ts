import type { SalesAnswer } from './productSales'

export type AssistantTask = 'order' | 'menu' | 'hold' | 'recipe' | 'batch' | 'branding' | 'closing'
export type AssistantAnswer = SalesAnswer | { task: AssistantTask }
