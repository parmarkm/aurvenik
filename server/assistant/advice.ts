import { z } from 'zod'
import { findings, type AdviceReview, type AdviceRow, type Finding } from '../../shared/advice/types'
import type { ModelConfig } from '../../shared/settings'
import { complete } from './completion'
import { ApiFailure } from './transport'

const instructions = [
  'You are reviewing one product for a kitchen shift. Rank the most useful decisions for the chef today.',
  'Return one JSON object with exactly one key "priorities". Its value must be an array of one to three distinct',
  'identifiers copied exactly from findings, most urgent first. No prose, amounts or other keys.',
  'The target covers the full day. The gap already accounts for sales and supply. Quantity is the requested',
  'whole-batch output or remaining drinks. canMake is the part that available materials can cover.',
  'pendingShortage means materials are missing for existing plans. shortage refers to the additional demand.',
  'Prioritize recipe gaps and shortages that prevent preparation. Consider transfers, incoming stock,',
  'in-progress and planned batches before another mix. A made-to-order drink needs no bakery batch.',
  'Weigh potential surplus and recorded waste against the trend and the strength of sales history.',
  'recent and previous are daily averages over successive seven-day windows, recent first.',
  'Use only the supplied evidence. Never invent an identifier or change a quantity.',
].join(' ')

// Project individual values. Names, prices, event text, recipes, IDs and original records stay on the counter.
function metrics(row: AdviceRow, choices: Finding[]) {
  const { bakery, outlet, reserved, inTransit, planned, inProgress } = row
  const { expected, soldToday, recent, previous, days, sellingDays, weekday, event } = row.demand
  return {
    mode: row.mode,
    supply: { bakery, outlet, reserved, inTransit, planned, inProgress },
    demand: { expected, soldToday, recent, previous, days, sellingDays, weekday },
    isEvent: !!event,
    target: row.target,
    gap: row.gap,
    quantity: row.quantity,
    canMake: row.canMake,
    yieldUnits: row.yieldUnits,
    shortLineCount: row.lines.filter(line => line.short > 0).length,
    pendingShortLineCount: row.pendingShortages?.length || undefined,
    waste: row.waste,
    findings: choices,
  }
}

function invalidReview() {
  return new ApiFailure('invalid', 'Could not validate the model’s priorities. Review the local figures or retry.')
}

export async function rankAdvice(row: AdviceRow, config: ModelConfig, key?: string): Promise<AdviceReview> {
  if (config.requiresKey && !key?.trim()) throw new ApiFailure('auth', 'Check the API key in AI settings.')
  const choices = findings.filter(id => row.findings.includes(id))
  if (!choices.length) throw invalidReview()
  const response = z.strictObject({
    priorities: z.array(z.enum(choices)).min(1).max(Math.min(3, choices.length)),
  })
  const messages = [
    { role: 'system', content: instructions },
    { role: 'user', content: JSON.stringify(metrics(row, choices)) },
  ]
  try {
    const content = await complete(config, messages, z.toJSONSchema(response), key)
    const { priorities } = response.parse(JSON.parse(content))
    if (new Set(priorities).size !== priorities.length) throw invalidReview()
    return { priorities }
  } catch (error) {
    if (error instanceof ApiFailure) throw error
    throw invalidReview()
  }
}
