import { z } from 'zod'

export type PriceRequest = { item?: string; supplier?: string; from?: string; to?: string }

const opening = /^(?:show|open|view|list|compare) (?:the )?(?:material |purchase )?(?:prices?|price (?:movement|history|chart|trend|graph))(?: (?:of|for) (.+))?$/i
const range = / between (\d{4}-\d{2}-\d{2}) and (\d{4}-\d{2}-\d{2})$/i

// Only read requests belong here. Inventory resolves codes and names from the active catalogue.
export function pricePrompt(text: string): PriceRequest | undefined {
  const query = text.trim().replace(/\s+/g, ' ')
  if (query.length > 500 || /;|\band (?:add|receive|pay|sell|confirm|post|delete|issue|order)\b/i.test(query)) return
  const match = opening.exec(query)
  if (!match) return
  if (!match[1]) return {}
  const dates = range.exec(match[1])
  const target = match[1].replace(range, '')
  if (/\bbetween\b/i.test(target)) return
  const [item, supplier, extra] = target.split(/ from /i)
  if (!item || supplier === '' || extra !== undefined) return
  const request: PriceRequest = { item }
  if (supplier) request.supplier = supplier
  if (dates) {
    const [, from, to] = dates
    if (!z.iso.date().safeParse(from).success || !z.iso.date().safeParse(to).success || from > to) return
    Object.assign(request, { from, to })
  }
  return request
}
