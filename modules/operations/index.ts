import { hasStaffPermission, type StaffPermission, type StaffRole } from '../staff/index'

export type Access = StaffPermission | 'shared'
export type Policy = 'read' | 'review' | 'manual'

// The task identifies an editor or a report, never a database operation.
const permissions = {
  order: 'counter', menu: 'admin', hold: 'counter', recipe: 'production', batch: 'shared',
  branding: 'admin', closing: 'counter', materials: 'production', staff: 'admin', dashboard: 'shared',
  books: 'admin', activity: 'admin', inventory: 'production', ai: 'admin', receipt: 'admin', general: 'admin', sales: 'counter',
} as const satisfies Record<string, Access>

export type AssistantTask = keyof typeof permissions

export function allows(role: StaffRole | undefined, permission: Access) {
  return !!role && (permission === 'shared' || hasStaffPermission(role, permission))
}

export function allowsTask(role: StaffRole | undefined, task: AssistantTask) {
  if (task === 'activity') return role === 'admin'
  return allows(role, permissions[task])
}

export function route(task: AssistantTask, policy: Policy, access: Access = permissions[task]) {
  return { task, policy, access }
}

export type Operation = ReturnType<typeof route> & { id: string }

export function permits(role: StaffRole | undefined, operation: Operation) {
  return allowsTask(role, operation.task) && allows(role, operation.access)
}

// Preserve the parser's action union so new actions need a help example.
type OperationId<Name extends string, T> = T extends { action: infer Key extends string }
  ? `${Name}.${Key}` : Name

// A parser is the module's input contract. Keep the validated values inside
// the editor. The assistant response only needs a destination.
export function register<T, Name extends string = string>(
  name: Name, parse: (text: string) => T | undefined, handler: (value: T) => ReturnType<typeof route>,
) {
  return (text: string) => {
    const value = parse(text)
    if (value === undefined) return
    const action = typeof value === 'object' && value && 'action' in value ? '.' + value.action : ''
    return { id: (name + action) as OperationId<Name, T>, ...handler(value) }
  }
}

export function resolveOperation(handlers: ((text: string) => Operation | undefined)[], text: string) {
  for (const handle of handlers) {
    const operation = handle(text)
    if (operation) return operation
  }
}
