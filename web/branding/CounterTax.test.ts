import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import type { Sale } from '../../shared/contracts'
import { Invoice } from './Invoice'
import { ThermalReceipt } from './ThermalReceipt'

const sale: Omit<Sale, 'operationId'> = {
  number: 4, service: 'Dine in', createdAt: '2026-12-21T04:30:00Z', total: 10600,
  lines: [{ name: 'Test item', productId: 'item', quantity: 1, price: 10600 }],
  receiptInfo: { businessName: 'Example Café', address: '', phone: '', footer: 'Approved footer' },
  fiscal: {
    number: 'TI/2026/000023', kind: 'invoice', date: '2026-12-21', policyRevision: 2,
    legalName: 'Example Co', location: 'Ground floor', stateCode: '04',
    gstin: '04ABCDE1234F1Z5', supplierAddress: 'Market Street', fssai: '',
    base: 10000, tax: { cgst: 250, sgst: 0, utgst: 250, igst: 0, cess: 100 },
    lines: [{
      productId: 'item', code: '1905', supply: 'goods', treatment: 'taxable',
      gstBps: 500, cessBps: 100, base: 10000,
    }],
  },
}

for (const layout of [Invoice, ThermalReceipt]) {
  test('POS-01 · ' + layout.name + ' preview is unnumbered and uses the same approved figures as print', () => {
    const preview = renderToStaticMarkup(createElement(layout, { sale, sample: true }))
    const issued = renderToStaticMarkup(createElement(layout, { sale }))
    expect(preview).toContain('Practice preview')
    expect(preview).not.toMatch(/TI\/2026\/000023|#0004|data-print-/)
    expect(issued).toContain('TI/2026/000023')
    expect(issued).toContain('#0004')
    for (const html of [preview, issued]) {
      expect(html).toContain('HSN 1905 · GST 5.00% · Cess 1.00% included')
      expect(html).toContain('Chandigarh (04)')
      expect(html).toContain('UTGST')
      expect(html).toContain('₹2.50')
      expect(html).toContain('₹106.00')
      expect(html).toContain('Approved footer')
      expect(html).not.toMatch(/IGST|SGST|FSSAI/)
    }
  })
}
