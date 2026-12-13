import { receiptInfo, type Settings } from '../../shared/settings'
import { catalog } from '../../shared/catalog'
import { appearance } from '../branding/appearance'
import { Switch } from './Switch'
import { money } from '../format'
import { ReceiptHeader, ReceiptFooter } from '../ReceiptBrand'

type Props = { values: Settings; change: (next: Settings['receipt']) => void }

export function Receipts({ values, change }: Props) {
  const { receipt } = values
  const info = receiptInfo(values)
  return <>
    <div><h2>Receipts</h2><p>Customize new receipts. Past sales keep their original details.</p></div>
    <Switch label="Show contact details" hint="Include the phone and address saved in General."
      checked={receipt.showContact} toggle={() => change({ ...receipt, showContact: !receipt.showContact })}/>
    <label>Receipt footer
      <textarea maxLength={160} rows={2} placeholder="Thank you for visiting!"
        value={receipt.footer} onChange={e => change({ ...receipt, footer: e.target.value })}/>
    </label>
    <div className="example-bill">
      <h3>Receipt preview</h3>
      <div className="receipt" style={appearance(values.branding)}>
        <ReceiptHeader info={info}/>
        <p>Demo receipt · {values.general.defaultService}</p>
        <div className="breakdown">
          <div><span>1 × {catalog[0].name}</span><b>{money(catalog[0].price)}</b></div>
        </div>
        <ReceiptFooter info={info}/>
      </div>
    </div>
  </>
}
