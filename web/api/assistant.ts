import type { EvaluationId, EvaluationResult } from '../../shared/evaluations'
import type { AssistantAnswer } from '../../shared/tasks'
import { request } from '../request'
import { inferenceTimeout } from './inferenceTimeout'

export const status = () => request<{assistant: boolean}>('/api/status')
export const ask = (prompt: string) => request<AssistantAnswer>('/api/assistant', { prompt }, 'POST', inferenceTimeout)
export const runCheck = (id: EvaluationId) =>
  request<EvaluationResult>('/api/assistant/check', { id }, 'POST', inferenceTimeout)
