import type { InsightTopic } from '../../shared/insights'
import type { PromptExample } from '../../shared/actions/index'

type Policy = PromptExample['policy']
export type ExampleRef = Pick<PromptExample, 'owner' | 'policy'> & {
  id: string
  text?: string
}

export type Coverage = {
  examples: ExampleRef[]
  control?: string
  insights?: true
  topic?: InsightTopic
}

export type Routes = Record<string, Coverage>

export function actions(owner: string, policy: Policy, first: string, ...others: string[]): Coverage {
  return { examples: [first, ...others].map(id => ({ owner, policy, id })) }
}

// Bind distinct workflows sharing a broad catalogue identifier to exact examples.
export function sample(owner: string, policy: Policy, id: string, text: string): Coverage {
  return { examples: [{ owner, policy, id, text }] }
}

export function combine(...rows: Coverage[]): Coverage {
  return { examples: rows.flatMap(row => row.examples) }
}

export function controlled(control: string, ...rows: Coverage[]): Coverage {
  return { control, ...combine(...rows) }
}

export function matches(ref: ExampleRef, sample: PromptExample) {
  return ref.owner === sample.owner && ref.id === sample.id && ref.policy === sample.policy
    && (ref.text === undefined || ref.text === sample.text)
}
