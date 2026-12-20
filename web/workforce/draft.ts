import { workforceInputSchema, validateChange, supportsPosition, type Employee, type Mapping, type Position,
  type Workforce, type WorkforceInput } from '../../shared/workforce'
import type { WorkforceIntent } from '../../shared/workforcePrompt'
import { newId } from '../operation'

export type Change = WorkforceInput['change']
export type Editor = { change: Change; prior?: Employee }
type View = Editor | { access: Employee } | { error: string }

function siteId(book: Workforce, position: Position, code?: string) {
  const current = book.mapping?.[position === 'bakery' ? 'bakeryId' : 'outletId'] ?? ''
  if (!code) return current
  const site = book.sites.find(s => s.code === code)
  if (!site) throw new Error('Unknown site ' + code + '. Check operating sites in General.')
  if (current && site.id !== current) throw new Error('The confirmed ' + position + ' site cannot be reassigned.')
  if (!supportsPosition(site, position)) throw new Error(code + ' is unavailable for the ' + position + '.')
  return site.id
}

function mapSites(book: Workforce, intent: WorkforceIntent): View {
  const mapping: Mapping = {
    bakeryId: siteId(book, 'bakery', intent.bakeryCode),
    outletId: siteId(book, 'outlet', intent.outletCode),
  }
  return { change: { kind: 'mapping', mapping } }
}

function draft(intent: WorkforceIntent, prior?: Employee): Employee {
  const retiring = intent.action === 'retire'
  const recipeTrial = intent.recipeTrial ?? (!intent.duties && prior?.recipeTrial)
  return {
    name: intent.name ?? prior?.name ?? '', job: intent.job ?? prior?.job ?? '',
    code: prior?.code ?? intent.code ?? '', username: intent.username ?? prior?.username ?? '',
    active: retiring ? false : intent.action === 'restore' || (prior?.active ?? true),
    ...(!retiring && recipeTrial && { recipeTrial: true }),
    duties: retiring ? [] : intent.duties ?? prior?.duties ?? [],
  }
}

function resolve(book: Workforce, intent: WorkforceIntent): View {
  if (intent.action === 'mapping') return mapSites(book, intent)
  const prior = book.employees.find(e => e.code === intent.code)
  if (prior && intent.action === 'access') return { access: prior }
  if (prior && intent.action === 'add') return { error: duplicate }
  if (!prior && intent.action !== 'add') return { error: 'Employee not found. Check the code or refresh staff.' }
  if (prior?.username && intent.username && prior.username !== intent.username) {
    return { error: 'This employee is already linked. The login cannot be replaced.' }
  }
  if (intent.username && !book.directory.accounts.some(row => row.username === intent.username && row.active && row.role !== 'admin')) {
    return { error: 'Choose an existing active account other than the Owner.' }
  }
  return { change: { kind: 'employee', employee: draft(intent, prior) }, prior }
}

export function start(book: Workforce, intent: WorkforceIntent): View {
  try {
    return resolve(book, intent)
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Review the site codes.' }
  }
}

const duplicate = 'That employee code already exists. Edit the existing employee instead.'

export function reviewInput(book: Workforce, { change, prior }: Editor) {
  const parsed = workforceInputSchema.safeParse({
    id: newId(), companyId: book.company?.id, revision: book.revision, directoryRevision: book.directory.revision, change,
  })
  if (!parsed.success) throw new Error(parsed.error.issues[0].message)
  const next = parsed.data.change
  if (!prior && next.kind === 'employee' && book.employees.some(item => item.code === next.employee.code)) {
    throw new Error(duplicate)
  }
  validateChange(book, parsed.data)
  return parsed.data
}
