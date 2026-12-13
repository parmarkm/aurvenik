import { brandingSchema, defaultBranding } from './branding'
import { z } from 'zod'

export function isLocalEndpoint(value: string) {
  if (!/^https?:\/\/[^/?#@\s\\]+\/?$/i.test(value) || !URL.canParse(value)) return false
  const { hostname } = new URL(value)
  if (hostname === 'localhost' || hostname === '[::1]' || /^\[f[cd][0-9a-f]{2}:/.test(hostname)) {
    return true
  }
  return /^\d+\.\d+\.\d+\.\d+$/.test(hostname)
    && /^(?:127|10|192\.168|172\.(?:1[6-9]|2\d|3[01]))\./.test(hostname)
}

export function isLocalModel(value: string) {
  return /^[a-z0-9][a-z0-9_.:/-]{0,127}$/i.test(value) && !/[:-]cloud$/i.test(value)
}

export const endpointSchema = z.string().trim().max(256).refine(isLocalEndpoint,
  'Enter an HTTP or HTTPS address for localhost or a private IP, without a path.')

const general = z.strictObject({
  businessName: z.string().trim().min(1, 'Enter a business name.').max(80),
  address: z.string().trim().max(180),
  phone: z.string().trim().max(32).refine(
    value => !value || /^(?=.*\d)[0-9 ()+.\-]+$/.test(value), 'Enter a phone number or leave it blank.',
  ),
  defaultService: z.enum(['Dine in', 'Takeaway']),
})

const receipt = z.strictObject({
  footer: z.string().trim().max(160),
  showContact: z.boolean(),
})

export const apiKeySchema = z.string().trim().regex(/^[!-~]{1,4096}$/, 'Enter a valid API key.')
export const probeSchema = z.strictObject({ baseUrl: endpointSchema, apiKey: apiKeySchema.optional() })

const catalog = z.enum(['info', 'models', 'tags'])
const ai = z.strictObject({
  enabled: z.boolean(),
  baseUrl: endpointSchema,
  catalog: catalog.optional(),
  requiresKey: z.boolean().optional(),
  model: z.string().trim().refine(value => !value || isLocalModel(value), 'Check the model name.'),
}).refine(({ enabled, model }) => !enabled || !!model,
  { path: ['model'], message: 'Check the API before enabling AI.' })
  .refine(({ catalog, model }) => !catalog || model === 'default' || (catalog === 'tags' && model === 'default:latest'),
    { path: ['model'], message: 'Use the default model advertised by the API.' })

export type ApiProbe = z.infer<typeof probeSchema>
export type ModelConfig = Omit<Settings['ai'], 'enabled'>
export type ModelList = {
  models: string[]
  limits?: Array<{ name: string; maxInputTokens?: number; maxTokens?: number }>
}
export type Catalog = ModelList & { catalog: z.infer<typeof catalog> }
export type KeyRequest = { state: 'key-required'; rejected: boolean }
export type ApiCheck = KeyRequest | (Catalog & { state: 'ready'; requiresKey: boolean })
export type ModelCheck = KeyRequest | { ok: true; requiresKey: boolean }

export function defaultModel(list: Catalog) {
  if (list.models.includes('default')) return 'default'
  if (list.catalog === 'tags' && list.models.includes('default:latest')) return 'default:latest'
  return undefined
}

export const settingsSchema = z.strictObject({ general, receipt, ai, branding: brandingSchema })
export type Settings = z.infer<typeof settingsSchema>
export type Section = keyof Settings
export const defaultSettings: Settings = {
  general: { businessName: 'Aurvenik', address: '', phone: '', defaultService: 'Dine in' },
  receipt: { footer: '', showContact: true },
  branding: defaultBranding,
  ai: { enabled: false, baseUrl: 'http://127.0.0.1:4000', model: '' },
}

export type ReceiptInfo = ReturnType<typeof receiptInfo>
type ReceiptSettings = Pick<Settings, 'general' | 'receipt'> & Partial<Pick<Settings, 'branding'>>
export function receiptInfo({ general, receipt, branding }: ReceiptSettings) {
  return {
    businessName: general.businessName,
    address: receipt.showContact ? general.address : '',
    phone: receipt.showContact ? general.phone : '',
    footer: receipt.footer,
    ...(branding && { branding }),
  }
}
