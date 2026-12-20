import type { Access, AssistantTask, Operation, Policy } from '../../modules/operations/index'

export const workspaces = [
  'Counter', 'Dashboard', 'Production', 'Transfers', 'Waste',
  'Inventory management', 'Night close', 'Books', 'Management', 'Settings',
] as const
type Workspace = typeof workspaces[number]
type Match = (text: string) => boolean
type Resolve = (text: string) => Operation | undefined

// An exclusive match owns even incomplete requests. Never fall through to a
// less specific action or to the provider when a local parser rejects them.
export type ActionPack = {
  owner: string
  workspace: Workspace
  priority?: readonly { claim?: Match; resolve: Resolve }[]
  routes: readonly Resolve[]
  localOnly: readonly Match[]
  local: readonly Example[]
  model?: readonly Example[]
}

// Declare the expected destination independently of the resolver. Tests pass
// each literal back through the real parser, permission gate and dispatcher.
type Example = readonly [
  id: string, task: AssistantTask, access: Access, policy: Policy, text: string, workspace?: Workspace,
]

export type PromptExample = Operation & {
  owner: string
  group: Workspace
  text: string
  source: 'local' | 'model'
}

function dated(text: string, now: number) {
  return text.replace(/\{(yesterday|tomorrow)\}/g, (_, day) => {
    const offset = day === 'tomorrow' ? 1 : -1
    return new Date(now + offset * 86400000 + 330 * 60000).toISOString().slice(0, 10)
  })
}

export function examples(pack: ActionPack, source: PromptExample['source'], now: number): PromptExample[] {
  return (pack[source] ?? []).map(([id, task, access, policy, text, group = pack.workspace]) =>
    ({ owner: pack.owner, source, id, task, access, policy, text: dated(text, now), group }))
}

// A parser with several actions needs an example for every distinct ID.
// Runtime checks additionally verify dynamic IDs, access and destinations.
type Priority<P extends ActionPack> = P extends { priority: readonly { resolve: infer R extends Resolve }[] } ? R : never
type Resolvers<P extends ActionPack> = P['routes'][number] | Priority<P>
type Literal<Id> = Id extends `${string}.${infer Key}` ? string extends Key ? never : Id : Id
type RequiredIds<P extends ActionPack> = Literal<NonNullable<ReturnType<Resolvers<P>>>['id']>
type Missing<P extends ActionPack> = Exclude<RequiredIds<P>, P['local'][number][0]>

export function definePack<const P extends ActionPack>(
  pack: P & ([Missing<P>] extends [never] ? unknown : { missingExamples: Missing<P> }),
): ActionPack {
  return pack
}
