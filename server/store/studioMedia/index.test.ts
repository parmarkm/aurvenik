import { createCanvas, loadImage } from '@napi-rs/canvas'
import { expect, test } from 'vitest'
import { referenceFixture } from '../../../tests/referenceFixture'
import { validateEvidence } from './index'

const attachment = { action: 'attachEvidence', source: 'Test camera', caption: 'Test method' } as const

test.each(['jpeg', 'png', 'webp'] as const)('RCP-04 private %s derivative is cropped and rotated independently', async format => {
  const canvas = createCanvas(40, 20)
  canvas.getContext('2d').fillRect(1, 2, 11, 13)
  const encoded = format === 'png' ? canvas.encodeSync('png') : canvas.encodeSync(format, 90)
  const file = { ...attachment, data: encoded.toString('base64'), type: 'image/' + format, crop: 'centre90' }
  const copy = await validateEvidence(file)
  expect(await validateEvidence(file)).toBe(copy)
  expect(copy).not.toBe(file.data)
  const decoded = await loadImage(Buffer.from(copy!, 'base64'))
  expect([decoded.width, decoded.height]).toEqual([15, 30])
  await expect(validateEvidence({ ...file, data: file.data.slice(0, 20) })).rejects.toMatchObject({ statusCode: 400 })
  await expect(validateEvidence({ ...file, type: 'application/pdf' })).rejects.toMatchObject({ statusCode: 400 })
})

test('RCP-04 keeps PDFs separate from physical batch photographs', async () => {
  const file = { ...attachment, type: 'application/pdf', data: referenceFixture().reference.pdf.base64 }
  expect(await validateEvidence(file)).toBeUndefined()
  await expect(validateEvidence({ ...file, angle: 'top' })).rejects.toMatchObject({ statusCode: 400 })
})
