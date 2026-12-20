import { insightPageSize, insightRequest, type InsightAnswer, type InsightRequest, type InsightTopic } from '../shared/insights'
import { ask } from './api'
import { request } from './request'

export const readInsight = (query: InsightRequest) =>
  request<InsightAnswer>('/api/assistant/insight', query, 'POST', query.rank ? 125_000 : 20_000)

// Send only a topic and a cursor. Never replay the report, transcript or role.
export function askInContext(text: string, previous?: InsightTopic, page?: InsightAnswer) {
  const direction = text.trim().toLowerCase().replace(/[.?]$/, '')
  if (page && /^(?:show )?(?:more|next page|first page|previous page)$/.test(direction)) {
    const { topic, offset = 0 } = page.query
    const next = offset + page.rows.length
    const first = direction.endsWith('first page')
    const back = direction.endsWith('previous page')
    const target = first ? 0 : back ? Math.max(0, offset - insightPageSize) : next < page.count ? next : offset
    return readInsight({ topic, detail: true, offset: target })
  }
  const query = insightRequest(text, previous)
  return query ? readInsight(query) : ask(text)
}
