import type { AssistantTask } from './tasks'

function topic(task: AssistantTask, label: string, ...aliases: string[]) {
  return { task, label, prompt: 'Summarize ' + label.toLowerCase(), aliases: [label.toLowerCase(), ...aliases] }
}

// Each report inherits the manual workspace's access policy. The server
// accepts only these keys and reads the source again on every follow-up.
export const insightTopics = {
  dashboard: topic('dashboard', 'Dashboard', 'operations', 'stock', 'stock levels', 'shift'),
  batch: topic('batch', 'Batches', 'production', 'production queue', 'bakery'),
  transfers: topic('dashboard', 'Transfers', 'replenishment', 'dispatches'),
  expiry: topic('dashboard', 'Expiry', 'expiring stock', 'expired batches'),
  waste: topic('dashboard', 'Waste', 'wastage'),
  purchases: topic('dashboard', 'Purchased products', 'resale stock'),
  sales: topic('sales', 'Sales', 'sales today', 'today’s sales', 'daily sales'),
  order: topic('order', 'Orders', 'orders today', 'today’s orders'),
  hold: topic('hold', 'Held orders', 'holds'),
  closing: topic('closing', 'Night close', 'closing'),
  shortages: topic('closing', 'Shortages', 'stock shortages', 'night close shortages'),
  recipe: topic('recipe', 'Recipes', 'recipe coverage'),
  materials: topic('materials', 'Materials', 'ingredients and packaging', 'material usage'),
  inventory: topic('inventory', 'Inventory', 'material stock'),
  suppliers: topic('materials', 'Suppliers'),
  procurement: topic('materials', 'Procurement', 'purchase orders', 'purchases'),
  bills: topic('materials', 'Purchase bills', 'supplier invoices', 'bills'),
  payables: topic('materials', 'Payables', 'supplier balances', 'outstanding bills'),
  settlements: topic('materials', 'Supplier settlements', 'settlements', 'payments and credits'),
  calendar: topic('materials', 'Planning calendar', 'festival calendar', 'festivals and seasons'),
  forecast: topic('materials', 'Forecast', 'forecasts', 'intelligence', 'alerts'),
  books: topic('books', 'Books', 'practice books', 'accounts'),
  company: topic('general', 'Company', 'company profile'),
  sites: topic('general', 'Sites', 'operating sites', 'locations'),
  registrations: topic('general', 'Registrations', 'gst registrations', 'site registrations'),
  menu: topic('menu', 'Menu', 'menu items'),
  staff: topic('staff', 'Staff', 'staff accounts'),
  activity: topic('activity', 'Activity', 'activity log'),
  general: topic('general', 'General settings', 'settings'),
  receipt: topic('receipt', 'Receipt settings'),
  branding: topic('branding', 'Branding'),
  ai: topic('ai', 'AI settings', 'ai configuration'),
}

export type InsightTopic = keyof typeof insightTopics
export const insightPageSize = 8
export const insightKeys = Object.keys(insightTopics) as InsightTopic[]
export type InsightRequest = { topic: InsightTopic; detail: boolean; offset?: number; rank?: boolean }
export type InsightAnswer = {
  query: InsightRequest
  source: string
  summary: string
  rows: string[]
  count: number
  priorities?: string[]
  ranking?: 'available' | 'model' | 'fallback'
}

function normalize(text: string) {
  return text.trim().toLowerCase().replace(/'/g, '’').replace(/\s+/g, ' ').replace(/[.?]$/, '').replace(/^please /, '')
}

function subject(text: string) {
  const action = /^(summari[sz]e|analy[sz]e|explain|break down|show details for|show details of) (?:the )?(.+)$/.exec(text)
  if (action) return { name: action[2], detail: !action[1].startsWith('summari') }
  const question = /^(?:(?:give|show) me |show )?(?:a |the )?(summary|breakdown) of (?:the )?(.+)$/.exec(text)
  if (question) return { name: question[2], detail: question[1] === 'breakdown' }
  const suffix = /^(?:show )?(?:the )?(.+) (summary|breakdown)$/.exec(text)
  if (suffix) return { name: suffix[1], detail: suffix[2] === 'breakdown' }
}

const detailRequest = /^(?:show (?:me )?)?(?:more|more details|details|breakdown|explain|why|explain that|break it down)$/
const summaryRequest = /^(?:summary|summari[sz]e|show summary|refresh)$/
const rankRequest = /^prioriti[sz]e (?:this |these )?with ai$/

// Keep incomplete report requests on the counter even when they name
// private data that the regular task classifier would not recognize.
export function reservedInsightPrompt(prompt: string) {
  const text = normalize(prompt)
  return !!subject(text) || detailRequest.test(text) || summaryRequest.test(text) || rankRequest.test(text)
    || /^(?:show (?:me )?)?(?:details (?:of|for)|(?:next|first|previous) page)$/.test(text)
}

export function insightRequest(prompt: string, prior?: InsightTopic): InsightRequest | undefined {
  const text = normalize(prompt)
  if (prior === 'dashboard' && rankRequest.test(text)) {
    return { topic: prior, detail: false, rank: true }
  }
  if (prior && detailRequest.test(text)) {
    return { topic: prior, detail: true }
  }
  if (prior && summaryRequest.test(text)) return { topic: prior, detail: false }
  const request = subject(text)
  if (!request) return
  const topic = insightKeys.find(key => insightTopics[key].aliases.includes(request.name))
  if (topic) return { topic, detail: request.detail }
}
