import { DirectoryError } from '../directory'
import { dutyLabels, dutySite, eligibleDuties, locationOf, supportsPosition } from './authority'
import { workforceInputSchema, type Employee, type Mapping, type Position, type Workforce, type WorkforceInput } from './types'

function invalid(message: string): never {
  throw new DirectoryError(message, 400)
}

function checkSite(book: Workforce, position: Position, previous: string | undefined, id: string) {
  if (previous && previous !== id) invalid('A confirmed ' + position + ' site cannot be reassigned.')
  if (!id) return
  const site = book.sites.find(row => row.id === id && row.companyId === book.company?.id)
  if (!site || !supportsPosition(site, position)) invalid('Choose a compatible operating site for the ' + position + '.')
}

function checkMapping(book: Workforce, { bakeryId, outletId }: Mapping) {
  if (!bakeryId && !outletId) invalid('Choose at least one operating site.')
  checkSite(book, 'bakery', book.mapping?.bakeryId, bakeryId)
  checkSite(book, 'outlet', book.mapping?.outletId, outletId)
  if (book.mapping?.bakeryId === bakeryId && book.mapping.outletId === outletId) invalid('These sites are already saved.')
}

function checkLink(book: Workforce, person: Employee, prior?: Employee) {
  const { username, duties, active } = person
  if (prior?.username && prior.username !== username) invalid('Keep the existing login linked to this employee.')
  const assigned = duties.length || person.recipeTrial
  if (assigned && (!active || !username)) invalid('Only an active employee with a linked account can have duties.')
  if (!username) return
  const account = book.directory.accounts.find(row => row.username === username)
  if (!account || account.role === 'admin') invalid('Choose an existing staff account other than the Owner.')
  if (book.employees.some(row => row.username === username && row.code !== person.code)) {
    invalid('This account is already linked to another employee.')
  }
  if (!active && account.active) invalid('Disable the staff account before retiring this employee.')
  if (active && !account.active && (assigned || !prior?.username)) invalid('Choose an active staff account.')
  if (person.recipeTrial && (!book.mapping?.bakeryId || !eligibleDuties(account.role).includes('materialReceipt'))) {
    invalid('Assign recipe trials to a bakery role at a confirmed bakery site.')
  }
  for (const duty of duties) {
    if (!eligibleDuties(account.role).includes(duty)) invalid(dutyLabels[duty] + ' is outside this role.')
    if (!dutySite(book.mapping, duty)) invalid('Set up the ' + locationOf(duty) + ' site before assigning this duty.')
  }
}

function unchanged(old: Employee, next: Employee) {
  return old.name === next.name && old.job === next.job && old.username === next.username && old.active === next.active &&
    !!old.recipeTrial === !!next.recipeTrial && old.duties.length === next.duties.length && old.duties.every(duty => next.duties.includes(duty))
}

function checkEmployee(book: Workforce, person: Employee) {
  const prior = book.employees.find(row => row.code === person.code)
  if (!prior && !person.active) invalid('Add an active employee before retiring the record.')
  if (prior && unchanged(prior, person)) invalid('This employee is already up to date.')
  checkLink(book, person, prior)
}

export function validateChange(book: Workforce, command: WorkforceInput) {
  const parsed = workforceInputSchema.safeParse(command)
  if (!parsed.success) invalid(parsed.error.issues[0].message)
  const { companyId, revision, directoryRevision, change } = parsed.data
  if (companyId !== book.company?.id || revision !== book.revision || directoryRevision !== book.directory.revision) {
    throw new DirectoryError('Employee details or accounts changed. Reload staff and review again.', 409)
  }
  if (change.kind === 'mapping') checkMapping(book, change.mapping)
  else checkEmployee(book, change.employee)
}
