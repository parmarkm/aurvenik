import type { Services } from './ports'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Branding } from '../shared/branding'
import { maxLogoBytes, validLogo } from './logo-png'

const digest = /^[a-f0-9]{64}$/
const upload = z.strictObject({ data: z.string() })
const path = '/api/branding/logos'
// Only this route needs room for the base64 representation and JSON envelope.
const bodyLimit = 4 * Math.ceil(maxLogoBytes / 3) + 1024

// The branding schema already limits non-digest choices to built-in options.
export async function knownLogos({ primaryLogo, secondaryLogo }: Branding, logos?: Services['logos']) {
  for (const id of new Set([primaryLogo, secondaryLogo])) {
    if (digest.test(id) && !(await logos?.has(id))) return false
  }
  return true
}

export function registerLogos(app: FastifyInstance, logos: Services['logos']) {
  app.post(path, { bodyLimit }, async (request, reply) => {
    const input = upload.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: 'Choose one PNG logo to upload.' })
    const bytes = Buffer.from(input.data.data, 'base64')
    if (bytes.length > maxLogoBytes) return reply.code(413).send({ message: 'Use a logo up to 512 KiB.' })
    if (bytes.toString('base64') !== input.data.data || !validLogo(bytes)) {
      return reply.code(400).send({ message: 'Use a valid PNG logo up to 1024 × 1024 pixels.' })
    }
    return logos.save(bytes)
  })

  app.get<{ Params: { id: string } }>(path + '/:id', async (request, reply) => {
    const { id } = request.params
    const data = digest.test(id) ? await logos.read(id) : undefined
    if (!data) return reply.code(404).send({ message: 'Logo not found.' })
    return reply.type('image/png').header('Cross-Origin-Resource-Policy', 'same-origin').send(data)
  })
}
