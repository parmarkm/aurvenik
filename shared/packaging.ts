import { menuKey, menuProductSchema } from './products'
import { packagingLineSchema, RecipeError, type PackagingLine } from './recipes'

type Request =
  | { action: 'set'; product: string; line: PackagingLine }
  | { action: 'remove'; product: string; name: string }
  | { action: 'clear'; product: string }

function productKey(value: string) {
  const product = menuProductSchema.shape.name.safeParse(value)
  if (product.success) return menuKey(product.data)
}

export function packagingRequest(text: string) {
  return /^(?:set packaging for|remove (?:.+ from )?packaging for)\b/iu.test(text.trim())
}

export function packagingPrompt(text: string): Request | undefined {
  const prompt = text.trim().replace(/[.!]$/, '')
  const set = /^set packaging for (.+?) to (\d{1,3}) (.+) per unit$/iu.exec(prompt)
  if (set) {
    const product = productKey(set[1])
    const line = packagingLineSchema.safeParse({ name: set[3], units: Number(set[2]) })
    if (product && line.success && !/[,;]|\band \d+\b|\bper unit\b/iu.test(set[3])) {
      return { action: 'set', product, line: line.data }
    }
    return
  }
  const remove = /^remove (.+) from packaging for (.+)$/iu.exec(prompt)
  if (remove) {
    const product = productKey(remove[2])
    const name = packagingLineSchema.shape.name.safeParse(remove[1])
    if (product && name.success) return { action: 'remove', product, name: name.data }
    return
  }
  const clear = /^remove packaging for (.+)$/iu.exec(prompt)
  const product = clear && productKey(clear[1])
  if (product) return { action: 'clear', product }
}

export function packagingFor(request: Request, lines: PackagingLine[] = []): PackagingLine[] {
  if (request.action === 'clear') return []
  const key = menuKey(request.action === 'set' ? request.line.name : request.name)
  const target = lines.findIndex(line => menuKey(line.name) === key)
  if (request.action === 'remove') {
    if (target < 0) throw new RecipeError('Choose a packaging material on this recipe.', 400)
    return lines.filter((_, index) => index !== target)
  }
  if (target < 0) return [...lines, request.line]
  return lines.map((line, index) => index === target ? { ...line, units: request.line.units } : line)
}
