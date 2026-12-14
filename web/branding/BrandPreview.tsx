import { catalog } from '../../shared/catalog'
import { receiptInfo, type Settings } from '../../shared/settings'
import { sum } from '../format'
import { ThermalReceipt } from './ThermalReceipt'
import { Invoice } from './Invoice'

const lines = catalog.slice(0, 2).map(({ id, name, price }, index) => ({
  productId: id, name, price, quantity: index === 0 ? 2 : 1,
}))

type Props = { values: Settings; showSlip: boolean; select: (receipt: boolean) => void }

export function BrandPreview({ values, showSlip, select }: Props) {
  const sale = {
    receiptInfo: receiptInfo(values), lines, total: sum(lines), service: values.general.defaultService,
    number: 1, createdAt: '2026-01-01T04:00:00Z',
  }
  return <aside className="brand-preview">
    <div className="preview-toolbar">
      <h3>Preview</h3>
      <div role="group" aria-label="Preview format">
        <button type="button" aria-pressed={!showSlip} onClick={() => select(false)}>A4 invoice</button>
        <button type="button" aria-pressed={showSlip} onClick={() => select(true)}>Receipt</button>
      </div>
    </div>
    {showSlip ? <ThermalReceipt sale={sale} sample/> : <Invoice sale={sale} sample/>}
    <p>Sample order · Edit the business name in General and the footer in Receipts.</p>
  </aside>
}
