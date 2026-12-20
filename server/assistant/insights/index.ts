import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { insightPageSize, insightKeys, insightTopics, type InsightAnswer, type InsightRequest } from '../../../shared/insights'
import { allowsTask } from '../../../shared/tasks'
import type { StaffSource } from '../../directory'
import { staffRole } from '../../staff'
import type { Evidence } from './evidence'
import { project, type Reads } from './project'
import { priorities, type Connection } from './rank'

const query = z.strictObject({
  topic: z.enum(insightKeys),
  detail: z.boolean(),
  offset: z.int().min(0).max(1_000_000).optional(),
  rank: z.boolean().optional(),
}).refine(row => (!row.rank || row.topic === 'dashboard') && (!row.offset || row.detail))

async function answer(query: InsightRequest, report: Evidence, connection: Connection): Promise<InsightAnswer> {
  const { source, summary, rows } = report
  const offset = query.offset ?? 0
  const ranking = await priorities(report, query.rank === true, connection)
  return { query, source, summary, count: rows.length, rows: query.detail ? rows.slice(offset, offset + insightPageSize) : [], ...ranking }
}

export function registerInsights(
  app: FastifyInstance, store: Reads, currentAI: Connection['currentAI'], keys: Connection['keys'], staff: Pick<StaffSource, 'read'>,
) {
  app.post('/api/assistant/insight', async (request, reply) => {
    const parsed = query.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ message: 'Select a report and try again.' })
    const role = staffRole(request)
    const { topic } = parsed.data
    if (!allowsTask(role, insightTopics[topic].task)) {
      return reply.code(403).send({ message: 'Your account cannot read this report.' })
    }
    const report = await project(topic, store, { role, staff, currentAI })
    return answer(parsed.data, report, { currentAI, keys })
  })
}
