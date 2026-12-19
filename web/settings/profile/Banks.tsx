import { maskedAccount } from '../../../shared/profile/banks'
import type { Field } from './fields'
import type { RegisterProps } from './Register'

const choices: [string, string][] = [['yes', 'Yes'], ['no', 'No']]
const types: [string, string][] = [['Current', 'Current'], ['Savings', 'Savings'], ['Other', 'Other']]

export const banks: Field[] = [
  { key: 'bank', label: 'Bank name', required: true },
  { key: 'branch', label: 'Branch', required: true },
  { key: 'holder', label: 'Account holder', required: true },
  { key: 'number', label: 'Account number', required: true, fixed: true },
  { key: 'ifsc', label: 'IFSC', required: true, fixed: true },
  { key: 'accountType', label: 'Account type', required: true, options: types },
  { key: 'upi', label: 'UPI ID' },
  { key: 'gateway', label: 'Gateway reference' },
  { key: 'collection', label: 'Default for collections', required: true, options: choices },
  { key: 'payment', label: 'Default for payments', required: true, options: choices },
]

export function Banks({ rows, edit }: RegisterProps) {
  if (!rows.length) return <p>No company bank accounts recorded.</p>
  return <>
    <p>To switch defaults, clear the previous account’s use first. These settings cannot move funds.</p>
    <ul className="profile-records">{rows.map(record => {
      const v = record.values
      return <li key={record.recordId}>
        <div>
          <strong>{v.bank} · {maskedAccount(v.number)}</strong>
          <p>{v.branch} · {v.accountType}</p>
          {v.collection === 'yes' && <p>Default for collections</p>}
          {v.payment === 'yes' && <p>Default for payments</p>}
        </div>
        <button className="secondary" aria-label={`Edit ${v.bank} ending ${v.number.slice(-4)}`}
          onClick={() => edit(record)}>Edit</button>
      </li>
    })}</ul>
  </>
}
