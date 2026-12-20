import { dutyLabels, dutySite, employeeScope, locationOf, type Duty, type Employee, type Workforce } from '../../shared/workforce'

export function siteText(book: Workforce, id?: string) {
  const site = book.sites.find(row => row.id === id)
  return site ? site.code + ' · ' + site.location : 'Not assigned'
}

export function dutyText(book: Workforce, duty: Duty) {
  const site = book.sites.find(row => row.id === dutySite(book.mapping, duty))
  return dutyLabels[duty] + ' · ' + (site?.code ?? 'Site needed')
}

function effective(book: Workforce, person: Employee) {
  const account = book.directory.accounts.find(row => row.username === person.username)
  if (!account?.active) return []
  const scope = employeeScope({ employees: [person], mapping: book.mapping }, account)
  if (!scope || scope.blocked) return []
  return person.duties.filter(duty => {
    if (duty === 'bakeryReview' || duty === 'outletReview') return scope.review.includes(locationOf(duty))
    return scope[duty]
  })
}

export function dutiesSummary(book: Workforce, person: Employee) {
  if (!person.username) return 'No linked account'
  if (!person.active) return 'Archived · no access'
  const account = book.directory.accounts.find(row => row.username === person.username)
  if (!account?.active) return 'Account inactive · no access'
  if (account.role === 'admin') return 'Owner access is managed in Accounts.'
  const duties = effective(book, person)
  const labels = duties.map(duty => dutyText(book, duty))
  if (employeeScope({ employees: [person], mapping: book.mapping }, account)?.recipeTrial) {
    labels.push('Recipe trials · ' + siteText(book, book.mapping?.bakeryId))
  }
  return labels.join('  /  ') || 'No site duties'
}

export function accountAccess(book: Workforce | null | undefined, username: string) {
  if (book === undefined) return 'Checking site duties…'
  if (book === null) return 'Site duties unavailable. Refresh staff to check.'
  const person = book.employees.find(row => row.username === username)
  if (!person) return ''
  return person.code + ' · ' + person.name + ' · ' + dutiesSummary(book, person)
}
