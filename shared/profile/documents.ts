import { z } from 'zod'
import { line } from './details'

export const imageKinds = ['Company logo', 'Company seal', 'Signature', 'Payment QR'] as const
export const documentKinds = [
  'Incorporation certificate', 'PAN', 'TAN', 'GST registration', 'FSSAI', 'Bank verification',
  'Board resolution', ...imageKinds, 'Other',
] as const

export const pdfLimit = 6 * 1024 * 1024
export const pdfStart = 'data:application/pdf;base64,'
export const pngStart = 'data:image/png;base64,'

export function needsImage(kind: string) {
  return imageKinds.some(choice => choice === kind)
}

export const documents = z.strictObject({
  title: line(120).min(1),
  kind: z.enum(documentKinds, { error: 'Choose a document type.' }),
  relatedId: z.uuid().optional(),
  from: z.iso.date().optional(),
  through: z.iso.date().optional(),
  filename: z.string().max(120).regex(/^[a-zA-Z0-9_-][a-zA-Z0-9 _-]*\.(?:pdf|png)$/, 'Check the attachment name.'),
  file: z.string().max(pdfLimit * 4 / 3 + pdfStart.length),
}).superRefine((values, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
  if (values.from && values.through && values.through < values.from) issue('Check the document validity dates.')
  if (values.kind === 'Payment QR' && !values.relatedId) issue('Select the related bank account.')
  if (values.kind === 'Signature' && !values.relatedId) issue('Select the related director.')
  const pdf = values.filename.endsWith('.pdf')
  if (pdf && needsImage(values.kind)) issue('Select an image for this type of attachment.')
  if (!values.file.startsWith(pdf ? pdfStart : pngStart)) issue('Check the file format.')
})
