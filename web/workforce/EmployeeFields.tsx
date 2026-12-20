import { staffRoleLabels } from '../../shared/staff'
import { dutyLabels, dutySite, eligibleDuties, locationOf, type Duty, type Employee, type Workforce } from '../../shared/workforce'
import { siteText } from './summary'

type Fields = {
  book: Workforce
  person: Employee
  prior?: Employee
  patch: (values: Partial<Employee>) => void
}

function Details({ person, patch, prior }: Fields) {
  return <>
    <label className="workspace-label">Employee code
      <input className="workspace-control" required readOnly={!!prior} maxLength={20} value={person.code}
        placeholder="E01" onChange={e => patch({ code: e.currentTarget.value.toUpperCase() })}/>
    </label>
    {!prior && <p>Use up to 20 letters, numbers or hyphens. This code stays with the employee.</p>}
    <label className="workspace-label">Full name
      <input className="workspace-control" required maxLength={80} value={person.name}
        autoComplete="off" onChange={e => patch({ name: e.currentTarget.value })}/>
    </label>
    <label className="workspace-label">Job
      <input className="workspace-control" required maxLength={60} placeholder="Pastry chef" value={person.job}
        onChange={e => patch({ job: e.currentTarget.value })}/>
    </label>
    {prior && <label className="people-choice">
      <input type="checkbox" checked={person.active}
        onChange={e => patch({ active: e.currentTarget.checked, duties: [], recipeTrial: undefined })}/>
      Active employee
    </label>}
  </>
}

function Login({ book, person, patch, prior }: Fields) {
  const accounts = book.directory.accounts.filter(account =>
    account.username === person.username || (account.role !== 'admin' && account.active &&
      !book.employees.some(row => row.username === account.username)))
  return <div>
    <label className="workspace-label">Linked account
      <select className="workspace-control" value={person.username} disabled={!!prior?.username || !person.active}
        onChange={e => patch({ username: e.currentTarget.value, duties: [], recipeTrial: undefined })}>
        <option value="">No linked account</option>
        {accounts.map(account => <option key={account.username} value={account.username}>
          {account.username} · {staffRoleLabels[account.role]}{!account.active && ' · Inactive'}
        </option>)}
      </select>
    </label>
    <p>{person.username ? 'Confirmed links stay with the employee.' :
      'Optional. Create a login separately in Accounts, or link one later.'}</p>
  </div>
}

function toggle(duties: Duty[], duty: Duty) {
  return duties.includes(duty) ? duties.filter(value => value !== duty) : [...duties, duty]
}

function DutyChoice({ book, person, patch, duty, allowed }: Fields & { duty: Duty; allowed: boolean }) {
  const siteId = dutySite(book.mapping, duty)
  const checked = person.duties.includes(duty)
  const site = siteId ? siteText(book, siteId) : 'Set up the ' + locationOf(duty) + ' site first'
  return <label className="people-choice">
    <input type="checkbox" aria-label={dutyLabels[duty]} checked={checked} disabled={!checked && (!allowed || !siteId)}
      onChange={() => patch({ duties: toggle(person.duties, duty) })}/>
    <span>{dutyLabels[duty]}<small>{allowed ? site : 'Unavailable for this account. Clear this duty.'}</small></span>
  </label>
}

function Duties(props: Fields) {
  const { book, person } = props
  const login = book.directory.accounts.find(account => account.username === person.username)
  if (!login) return null
  const available = login.active ? eligibleDuties(login.role) : []
  const choices = Array.from(new Set([...available, ...person.duties]))
  return <fieldset>
    <legend>Site duties</legend>
    <p>{login.active ? 'Only checked duties will be available. Other role permissions stay in place.'
      : 'This account is disabled. Clear any duties before saving.'}</p>
    {(person.recipeTrial || available.includes('materialReceipt')) && <label className="people-choice">
      <input type="checkbox" aria-label="Recipe trials" checked={!!person.recipeTrial}
        disabled={!person.recipeTrial && (!available.includes('materialReceipt') || !book.mapping?.bakeryId)}
        onChange={event => props.patch({ recipeTrial: event.currentTarget.checked || undefined })}/>
      <span>Recipe trials<small>Private formulas and evidence · {siteText(book, book.mapping?.bakeryId)}</small></span>
    </label>}
    {choices.map(duty => <DutyChoice key={duty} {...props} duty={duty} allowed={available.includes(duty)}/>)}
  </fieldset>
}

export function EmployeeFields(props: Fields) {
  return <>
    <Details {...props}/>
    <Login {...props}/>
    {props.person.active ? <Duties {...props}/> :
      <p>Archiving clears site duties. Deactivate any linked account in Accounts first.</p>}
  </>
}
