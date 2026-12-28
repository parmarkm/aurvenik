import type { FormEvent } from 'react'
import { parsePaise } from '../../shared/books/posting'
import type { DemandDraftView } from '../../shared/demandDrafts'
import { inr } from '../rupee'

type Fields = { submit: (event: FormEvent<HTMLFormElement>) => void }
export function ReceiveDraft({ view, invoice, submit }: Fields & { view: DemandDraftView; invoice?: string }) {
  return <form className="workspace-card workspace-stack" onSubmit={submit}>
    <h2>Receive demand draft</h2>
    {invoice && !view.invoices.some(row => row.number === invoice) && <p role="alert">This invoice has no available balance for a demand draft.</p>}
    <label className="workspace-label">Invoice
      <select required name="invoice" className="workspace-control" defaultValue={view.invoices.find(row => row.number === invoice)?.id ?? ''}>
        <option value="">Choose a credit invoice</option>
        {view.invoices.map(row => <option key={row.id} value={row.id}>{row.number} · {inr(row.available)} available</option>)}
      </select>
    </label>
    <label className="workspace-label">Issuing bank<input required name="bank" className="workspace-control" maxLength={80}/></label>
    <label className="workspace-label">Demand draft reference<input required name="reference" className="workspace-control" maxLength={40} autoComplete="off"/></label>
    <label className="workspace-label">Draft amount (₹)<input required name="amount" className="workspace-control" inputMode="decimal" maxLength={18}/></label>
    <button className="primary">Review demand draft</button>
  </form>
}

export function resolveFields(view: DemandDraftView, command: 'clear' | 'return') {
  return command === 'clear' ? <label className="workspace-label">Deposited bank account
    <select name="account" className="workspace-control" defaultValue="" required>
      <option value="">Choose bank asset account</option>
      {view.accounts.map(account => <option key={account.code} value={account.code}>{account.name} · {account.code}</option>)}
    </select>
  </label> : <label className="workspace-label">Return reason<input required name="reason" className="workspace-control" maxLength={200}/></label>
}

export function draftAmount(form: FormData) {
  return parsePaise(String(form.get('amount') ?? ''))
}
