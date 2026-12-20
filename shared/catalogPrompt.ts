import { newMaterialSchema, type NewMaterial } from './materialCatalog'
import { privatePrompt } from './staffPrompt'

type Kind = NewMaterial['kind']
export type CatalogFields = Partial<Omit<NewMaterial, 'operationId' | 'name' | 'kind'>>
export type CatalogRequest =
  | { action: 'add'; kind: Kind; name: string; fields?: CatalogFields }
  | { action: 'edit'; item: string; fields?: CatalogFields; reorderKind?: Kind }
  | { action: 'view'; item: string }

const changes = newMaterialSchema.omit({ operationId: true, kind: true, name: true }).partial()
const dayFields = new Map<string, keyof CatalogFields>([
  ['lead', 'leadDays'], ['lead time', 'leadDays'], ['cover', 'coverDays'],
  ['shelf life', 'shelfLifeDays'], ['safety', 'safetyDays'], ['safety stock', 'safetyDays'],
])
const clearable = new Map<string, keyof CatalogFields>([
  ...dayFields, ['gtin', 'gtin'], ['hsn', 'hsn'], ['reorder', 'reorderLevel'], ['reorder level', 'reorderLevel'],
])
type Field = { key: keyof CatalogFields; value?: number | string; reorderKind?: Kind }

function catalogField(text: string, edit: boolean): Field | undefined {
  const clear = /^clear (.+)$/i.exec(text)
  if (clear && edit) {
    const key = clearable.get(clear[1].toLowerCase())
    if (key) return { key }
  }
  const id = /^(code|category|hsn|gtin) (.+)$/i.exec(text)
  if (id) {
    const key = id[1].toLowerCase() as 'code' | 'category' | 'hsn' | 'gtin'
    if (edit && (key === 'code' || key === 'category')) return
    return { key, value: id[2] }
  }
  const reorder = /^reorder(?: level)? (\d+) (g|units?)$/i.exec(text)
  if (reorder) return {
    key: 'reorderLevel', value: Number(reorder[1]), reorderKind: reorder[2].toLowerCase() === 'g' ? 'ingredient' : 'packaging',
  }
  const days = /^(.+?) (\d+) days?$/i.exec(text)
  const key = days && dayFields.get(days[1].toLowerCase())
  if (key) return { key, value: Number(days[2]) }
}

function parseChanges(parts: string[], edit: boolean) {
  const entries: Record<string, unknown> = {}
  let reorderKind: Kind | undefined
  for (const part of parts) {
    const field = catalogField(part.trim(), edit)
    if (!field || Object.hasOwn(entries, field.key)) return
    entries[field.key] = field.value
    if (field.reorderKind) reorderKind = field.reorderKind
  }
  const parsed = changes.safeParse(entries)
  if (!parsed.success) return
  return { fields: parsed.data, reorderKind }
}

function requestFor(query: string): CatalogRequest | undefined {
  const add = /^(?:add|create|new) (?:a |an )?(?:new )?(ingredient|packaging|material)(?: (.+))?$/i.exec(query)
  const view = /^(show|trace|view|edit|update) (?:material(?: stock for)?|stock (?:of|for)|usage of|ingredient) (.+)$/i.exec(query)
  const value = add?.[2] ?? view?.[2]
  if (value && !newMaterialSchema.shape.name.safeParse(value).success) return
  if (add) return { action: 'add', kind: add[1].toLowerCase() === 'packaging' ? 'packaging' : 'ingredient', name: add[2] ?? '' }
  if (view) return { action: /^(edit|update)$/i.test(view[1]) ? 'edit' : 'view', item: view[2] }
}

export function catalogPrompt(text: string): CatalogRequest | undefined {
  if (text.length > 500 || /[;\r\n]/.test(text) || privatePrompt(text)) return
  const query = text.trim().replace(/\s+/g, ' ')
  if (/\b(?:and|then|also) (?:add|set|edit|receive|pay|sell|issue|confirm|post|save|clear|delete)\b/i.test(query)) return
  const [target, ...parts] = query.split(',')
  const command = requestFor(target.trim())
  if (!command || !parts.length) return command
  if (command.action === 'view') return requestFor(query)
  const proposal = parseChanges(parts, command.action === 'edit')
  if (!proposal) return
  const { fields, reorderKind } = proposal
  if (command.action === 'add') {
    if (!command.name || (reorderKind && command.kind !== reorderKind)) return
    return { ...command, fields }
  }
  return { ...command, fields, ...(reorderKind && { reorderKind }) }
}
