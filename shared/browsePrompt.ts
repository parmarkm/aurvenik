import { menuProductSchema } from './products'

type Query = {
  task: 'menu'
  action: 'menu' | 'archived'
  filter: 'All' | 'Available' | 'Archived'
  query: string
}

export type BrowsePrompt = Query
  | { task: 'recipe'; action: 'recipe'; product: string }
  | { task: 'sales'; action: 'receipts' | 'average' }

function menuQuery(text: string): Query | undefined {
  const match = /^(?:(available|archived|all) )?menu items(?: for (.+))?$/i.exec(text)
  if (!match) return
  const label = match[2] && menuProductSchema.shape.name.safeParse(match[2])
  if (label && !label.success) return
  const availability = match[1]?.toLowerCase()
  const archived = availability === 'archived'
  return {
    task: 'menu', action: archived ? 'archived' : 'menu', query: label ? label.data : '',
    filter: archived ? 'Archived' : availability === 'available' ? 'Available' : 'All',
  }
}

// A lookup can only navigate to the existing read view. The model never supplies a product ID or a date range.
export function browsePrompt(text: string): BrowsePrompt | undefined {
  const match = /^(?:please )?(?:show|open|view|list|find) (?:me )?(.+)$/i.exec(text.trim().replace(/[.?]$/, ''))
  if (!match) return
  const request = match[1]
  if (/^(?:today['’]s receipts|receipts today)$/i.test(request)) return { task: 'sales', action: 'receipts' }
  if (/^(?:today['’]s average order value|average order value today)$/i.test(request)) return { task: 'sales', action: 'average' }
  const recipe = /^(?:the )?(?:recipe|ingredients) for (.+)$/i.exec(request)
  if (recipe) {
    const name = menuProductSchema.shape.name.safeParse(recipe[1])
    if (name.success) return { task: 'recipe', action: 'recipe', product: name.data }
  }
  return menuQuery(request)
}
