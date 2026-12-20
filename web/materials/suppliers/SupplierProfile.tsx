import { ArrowLeft, ClipboardList, FileText, Pencil, ReceiptText } from 'lucide-react'
import { supplierTerms } from '../../../shared/planning/supplierCredit'
import { CreditSummary, TermsReview } from './SupplierTerms'
import { businessDate, money } from '../../format'
import { useDuty, usePermission } from '../../StaffGate'
import type { Profile, Supplier } from './directory'
import { supplierStatus } from './directory'
import { SupplierHistory } from './SupplierHistory'
import type { SupplierProps } from './Suppliers'

export type ProfileProps = SupplierProps & { row: Supplier; back: () => void }

function Purchases({ row: { profile, name }, bill, quote, order }: ProfileProps) {
  const canOrder = usePermission('reviewStock')
  const canReceive = useDuty('materialReceipt')
  if (profile && !profile.active) return <p>Reactivate this supplier to resume purchasing.</p>
  return <div className="material-tools">
    {canReceive && <button className="secondary" onClick={() => bill(name)}><ReceiptText size={17}/>New purchase bill</button>}
    {profile && quote && <button className="secondary" onClick={() => quote(name)}><FileText size={17}/>New quote</button>}
    {profile && canOrder && <button className="primary" onClick={() => order(name)}><ClipboardList size={17}/>New purchase order</button>}
  </div>
}

function Contact({ profile }: { profile: Profile }) {
  return <>
    <dl className="supplier-facts">
      {profile.contact && <div><dt>Contact person</dt><dd>{profile.contact}</dd></div>}
      {profile.phone && <div><dt>Phone</dt><dd><a href={'tel:' + profile.phone.replace(/[^+\d]/g, '')}>{profile.phone}</a></dd></div>}
      {profile.email && <div><dt>Email</dt><dd><a href={'mailto:' + profile.email}>{profile.email}</a></dd></div>}
      {profile.gstin && <div><dt>GSTIN</dt><dd>{profile.gstin}</dd></div>}
      {profile.address && <div><dt>Address</dt><dd>{profile.address}</dd></div>}
      <TermsReview input={profile}/>
      {profile.notes && <div><dt>Notes</dt><dd>{profile.notes}</dd></div>}
    </dl>
    <p>Updated by {profile.actor} · {businessDate(profile.createdAt)}</p>
  </>
}

function Balances({ accounts, totals }: Pick<Supplier, 'accounts' | 'totals'>) {
  const paid = accounts.reduce((sum, account) => sum + account.balance.paid, 0)
  const credited = accounts.reduce((sum, account) => sum + account.balance.credited, 0)
  return <dl className="supplier-balances">
    <div><dt>Billed incl. tax</dt><dd>{money(totals.total)}</dd></div>
    <div><dt>Paid</dt><dd>{money(paid)}</dd></div>
    <div><dt>Credits &amp; returns</dt><dd>{money(credited)}</dd></div>
    <div><dt>Supplier credit</dt><dd>{money(totals.credit)}</dd></div>
    <div><dt>Outstanding</dt><dd>{money(totals.due)}</dd></div>
  </dl>
}

export function SupplierProfile(props: ProfileProps) {
  const { back, row: { name, profile }, edit } = props
  const canEdit = usePermission('reviewStock')
  return <>
    <button className="stock-link" onClick={back}><ArrowLeft size={16}/>All suppliers</button>
    <section className="workspace-card workspace-stack supplier-profile">
      <div className="material-line">
        <div className="material-tools">
          <h2>{name}</h2>
          <span className="supplier-status" data-active={profile?.active}>{supplierStatus(profile)}</span>
        </div>
        {canEdit && <button className="secondary" onClick={() => edit(name)}>
          <Pencil size={16}/>{profile ? 'Edit supplier' : 'Register supplier'}
        </button>}
      </div>
      {profile ? <Contact profile={profile}/> :
        <p>This supplier appears on past bills. Register the supplier to record quotes and issue orders.</p>}
      <Purchases {...props}/>
      <Balances accounts={props.row.accounts} totals={props.row.totals}/>
      {!!profile?.creditDays && <CreditSummary terms={supplierTerms(props.book).get(props.row.key)}/>}
    </section>
    <SupplierHistory {...props}/>
  </>
}
