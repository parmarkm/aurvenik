import { useState } from 'react'
import type { BillDocument } from '../../shared/billing'
import { defaultBranding } from '../../shared/branding'
import { Modal } from '../Modal'
import { ReceiptFooter } from '../ReceiptBrand'
import { appearance } from '../branding/appearance'
import { PrintActions } from '../branding/PrintActions'
import { Header, titles } from './Header'
import { Lines } from './Lines'
import { Totals } from './Totals'
import '../branding/invoice.css'
import './paper.css'

type DocumentProps = { document: BillDocument }
type PrintProps = DocumentProps & { close: () => void; thermal?: boolean }

// One immutable snapshot feeds the pre-approval check and both issued layouts.
// Only a saved document can select a print stylesheet or invoke system printing.
function Paper({ bill, thermal, preview }: { bill: BillDocument; thermal: boolean; preview: boolean }) {
  const brand = bill.info.branding ?? defaultBranding
  return <article className="fiscal-paper" aria-label={preview ? 'Billing preview' : titles[bill.kind]}
    tabIndex={preview ? undefined : 0} data-print-ticket={preview || !thermal ? undefined : true}
    data-print-invoice={preview || thermal ? undefined : true}
    data-template={brand.template} style={appearance(brand)}>
    <Header bill={bill} thermal={thermal} preview={preview}/>
    <Lines bill={bill}/>
    <Totals bill={bill} preview={preview}/>
    <ReceiptFooter info={bill.info}/>
  </article>
}

export function BillingPreview({ document }: DocumentProps) {
  return <Paper bill={document} thermal={false} preview/>
}

export function BillingPrint({ document, close, thermal = false }: PrintProps) {
  const [ticket, select] = useState(thermal)
  return <Modal title={ticket ? 'Thermal · 80 mm' : 'A4 · Portrait'} close={close}>
    <Paper bill={document} thermal={ticket} preview={false}/>
    <PrintActions invoice={!ticket} toggle={() => select(!ticket)} close={close}/>
  </Modal>
}
