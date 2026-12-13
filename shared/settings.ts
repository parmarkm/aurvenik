import { z } from 'zod'

// Only this operator-controlled loopback service may receive the file-backed key.
export const liteLLMOrigin = 'http://127.0.0.1:4000'
export const gatewayAlias = 'default'

// Ollama is contacted by the server, so accept only a local origin, never an arbitrary URL.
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

// Settings from v0.1.1 have no provider field and use direct Ollama.
export const connectionSchema = z.strictObject({
  provider: z.enum(['ollama', 'litellm']).optional(),
  baseUrl: endpointSchema,
}).refine(({ provider, baseUrl }) => provider !== 'litellm' || baseUrl === liteLLMOrigin,
  { path: ['baseUrl'], message: 'Use the local LiteLLM gateway on port 4000.' })

export const gatewayTestSchema = z.strictObject({
  provider: z.literal('litellm'),
  baseUrl: z.literal(liteLLMOrigin),
  model: z.literal(gatewayAlias),
})

const ai = connectionSchema.safeExtend({
  enabled: z.boolean(),
  model: z.string().trim().refine(value => !value || isLocalModel(value),
    'Choose a local model without spaces or a cloud tag.'),
}).refine(({ provider, model }) => provider !== 'litellm' || model === gatewayAlias,
  { path: ['model'], message: 'LiteLLM uses the default route only.' })
  .refine(({ enabled, model }) => !enabled || !!model,
  { path: ['model'], message: 'Choose a model to enable AI.' })

export type Connection = z.infer<typeof connectionSchema>
export type ModelConfig = Connection & { model: string }
export type GatewayTest = z.infer<typeof gatewayTestSchema>
export type ModelList = {
  models: string[]
  limits?: Array<{ name: string; maxInputTokens?: number; maxTokens?: number }>
}

export const settingsSchema = z.strictObject({ general, receipt, ai })
export type Settings = z.infer<typeof settingsSchema>
export type Section = keyof Settings
export const defaultSettings: Settings = {
  general: { businessName: 'Aurvenik', address: '', phone: '', defaultService: 'Dine in' },
  receipt: { footer: '', showContact: true },
  ai: { enabled: false, baseUrl: 'http://127.0.0.1:11434', model: '' },
}

export type ReceiptInfo = ReturnType<typeof receiptInfo>
export function receiptInfo({ general, receipt }: Pick<Settings, 'general' | 'receipt'>) {
  return {
    businessName: general.businessName,
    address: receipt.showContact ? general.address : '',
    phone: receipt.showContact ? general.phone : '',
    footer: receipt.footer,
  }
}
