import { UserPlus } from 'lucide-react'
import { staffRoleLabels } from '../../shared/staff'
import type { Employee, Workforce } from '../../shared/workforce'
import { Modal } from '../Modal'
import type { Panel } from './useWorkforce'
import { dutiesSummary } from './summary'
import { SiteCard } from './Sites'

type Props = { book: Workforce; select: Panel['select'] }
type Member = { person: Employee; book: Workforce }

function Identity({ person }: { person: Employee }) {
  return <div className="people-row">
    <div><strong>{person.name}</strong><p>{person.code} · {person.job}</p></div>
    <span className="people-state" data-active={person.active}>{person.active ? 'Active' : 'Archived'}</span>
  </div>
}

function account({ book, person }: Member) {
  const login = book.directory.accounts.find(entry => entry.username === person.username)
  return login ? login.username + ' · ' + staffRoleLabels[login.role] : 'No linked account'
}

export function EmployeeSummary(props: Member) {
  return <div className="people-summary">
    <Identity person={props.person}/>
    <p>{account(props)}</p>
    {props.person.username && <p>{dutiesSummary(props.book, props.person)}</p>}
  </div>
}

export function EmployeeAccess({ close, ...props }: Member & { close: () => void }) {
  return <Modal title="Employee access" close={close}>
    <EmployeeSummary {...props}/>
    <p>Supplier payments, credits, Books and GST require the Owner. Salary access is unavailable.</p>
    <button className="primary" onClick={close}>Done</button>
  </Modal>
}

function MemberRow({ person, book, select }: Props & Member) {
  return <li>
    <Identity person={person}/>
    <p>{person.username && person.username + ' · '}{dutiesSummary(book, person)}</p>
    <div className="people-actions">
      <button className="secondary" aria-label={'Review access ' + person.code}
        onClick={() => select({ action: 'access', code: person.code })}>Review access</button>
      <button className="secondary" aria-label={'Edit employee ' + person.code}
        onClick={() => select({ action: 'edit', code: person.code })}>Edit employee</button>
    </div>
  </li>
}

function Register({ book, select }: Props) {
  return <section className="workspace-card">
    <div className="people-row">
      <div><h2>Employees</h2><p>{book.company?.legalName}</p></div>
      <button className="primary" onClick={() => select({ action: 'add' })}><UserPlus size={17}/>Add employee</button>
    </div>
    {!book.employees.length ? <div className="people-empty">
      <h3>No employees yet</h3><p>Add a team member with or without an account. You can assign duties later.</p>
    </div> : <ul className="people-list">
      {book.employees.map(person => <MemberRow key={person.code} person={person} book={book} select={select}/>)}
    </ul>}
  </section>
}

export function People(props: Props) {
  return <div className="people-layout">
    <Register {...props}/>
    <SiteCard book={props.book} edit={() => props.select({ action: 'mapping' })}/>
  </div>
}
