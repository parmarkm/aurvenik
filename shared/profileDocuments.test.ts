import { expect, test } from 'vitest'
import { documents, pdfStart, pngStart } from './profile/documents'

const doc = { title: 'Example', kind: 'Board resolution', filename: 'test.pdf', file: pdfStart + 'YWJj' }

test.each([
  { filename: '../parent.pdf' }, { filename: 'upload.svg' }, { filename: 'image.png' }, { kind: 'Company seal' },
  { kind: 'Signature', filename: 'sign.png', file: pngStart + 'YWJj' }, { kind: 'Payment QR' }, { file: 'data:text/html,x' },
  { through: '2026-01-01', from: '2026-02-01' }, { from: '2026-11-31' },
])('invalid document proposals fail before upload %j', change => {
  expect(documents.safeParse({ ...doc, ...change }).success).toBe(false)
})
