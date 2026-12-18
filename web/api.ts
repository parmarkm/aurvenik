import type { CartClaim, RecoverableCart, RecoverCart, ReleaseCart } from '../shared/carts'
import type { ActivityPage, ActivityQuery } from '../shared/activity'
import type { BatchLabelJob, LabelRequest } from '../shared/batchLabel'
import type { PurchaseInput } from '../shared/purchases'
import type { InventoryInput, InventoryReview, InventoryView } from '../shared/inventory'
import type { DashboardData } from '../shared/dashboard'
import type { MaterialReceipt, MaterialReceiptInput, MaterialTotal } from '../shared/materials'
import type { ProductionScheduleInput } from '../shared/productionSchedule'
import type { ShortageDecision, ShortageReport } from '../shared/shortages'
import type { ClosingInput, ClosingRecord, ClosingSettings, ClosingView } from '../shared/closing'
import type { WasteDecision, WasteInput, WasteLocation, WasteRecord } from '../shared/waste'
import type { Replenishment, ReplenishmentInput } from '../shared/replenishment'
import type { BatchAllocation, StockChange } from '../shared/stock'
import type { Directory, DirectoryInput } from '../shared/directory'
import type { StaffSession } from '../shared/staff'
import type { EvaluationId, EvaluationResult } from '../shared/evaluations'
import type { BatchBook, BatchPlan, BatchInput, BatchOutputInput, OutletReceiptInput } from '../shared/batches'
import type { Recipe, RecipeEdit } from '../shared/recipes'
import type { KitchenTicket } from '../shared/kitchen'
import type { Held, HoldClaim, HoldInput } from '../shared/holds'
import type { AssistantAnswer } from '../shared/tasks'
import type { MenuData, MenuEdit } from '../shared/products'
import type { Basket } from '../shared/basket'
import type { Checkout, Sale, SalesSummary } from '../shared/contracts'
import type { ApiCheck, ApiProbe, ModelCheck, Settings, Section } from '../shared/settings'

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function request<T>(url: string, body?: unknown, method = 'POST', timeout = 20_000): Promise<T> {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout),
    ...(body && typeof body === 'object' ? {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    } : {}),
  })
  const data = await response.json()
  if (response.status === 401 && url.startsWith('/api/')) window.dispatchEvent(new Event('aurvenik:sign-in-required'))
  if (!response.ok) throw new ApiError(data.message || 'Please try again.', response.status)
  return data
}

export const receivePurchase = (input: PurchaseInput) => request<BatchPlan>('/api/purchases', input, 'PUT')
export const getInventory = () => request<InventoryView>('/api/inventory')
export async function saveInventory(input: InventoryInput) {
  await request<InventoryReview>('/api/inventory', input, 'PUT')
  return getInventory()
}
export function getActivity({ search, before }: ActivityQuery) {
  const params = new URLSearchParams({ search })
  if (before) params.set('before', String(before))
  return request<ActivityPage>('/api/activity?' + params)
}
export const getDashboard = () => request<DashboardData>('/api/dashboard')
export const getDirectory = () => request<Directory & { managedExternally: boolean }>('/api/staff')
export const saveAccount = (input: DirectoryInput) => request<Directory>('/api/staff', input, 'PUT')
export const staffSession = () => request<StaffSession>('/staff/session')
export const staffSignIn = (username: string, password: string) =>
  request<StaffSession>('/staff/sign-in', { username, password })
export const staffSignOut = () => request<StaffSession>('/staff/sign-out', {})

export const getCarts = () => request<RecoverableCart[]>('/api/carts')
export const recoverCart = (input: RecoverCart) => request<RecoverableCart>('/api/carts/recover', input)
export const releaseCart = (input: ReleaseCart) => request<{ orderId: string; command: string }>('/api/carts/release', input)
export const reserveStock = (input: StockChange) =>
  request<{ command: string; allocation: BatchAllocation[] }>('/api/stock/reservation', input, 'PUT')
export const checkout = (input: Checkout) => request<Sale>('/api/checkout', input)
export const today = () => request<SalesSummary>('/api/sales/today')
export const status = () => request<{assistant: boolean}>('/api/status')
// Allow discovery and a sample request, including a possible authentication challenge.
const inferenceTimeout = 125_000
export const getMenu = () => request<MenuData>('/api/menu')
export const saveItem = (edit: MenuEdit) => request<MenuData>('/api/menu', edit, 'PUT')
export const reviewItem = (prompt: string, revision: number) =>
  request<MenuEdit['product']>('/api/assistant/menu', { prompt, revision }, 'POST', inferenceTimeout)
export const reviewOrder = (prompt: string, basket: Basket, revision: number) =>
  request<Basket>('/api/assistant/order', { prompt, basket, revision }, 'POST', inferenceTimeout)
export const ask = (prompt: string) => request<AssistantAnswer>('/api/assistant', { prompt }, 'POST', inferenceTimeout)
export const uploadLogo = (data: string) => request<{ id: string }>('/api/branding/logos', { data })
export const settings = () => request<Settings>('/api/settings')
export function saveSettings<K extends Section>(section: K, value: Settings[K], apiKey?: string) {
  const body = section === 'ai' && apiKey ? { ...value, apiKey } : value
  return request<Settings>('/api/settings/' + section, body, 'PUT', section === 'ai' ? inferenceTimeout : 20_000)
}

export const checkApi = (input: ApiProbe) =>
  request<ApiCheck>('/api/settings/ai/test', input, 'POST', 35_000)
export const testModel = (input: ApiProbe) =>
  request<ModelCheck>('/api/settings/ai/test-model', input, 'POST', inferenceTimeout)

export const claimPayment = (input: HoldClaim | CartClaim) =>
  request<{ seconds: number }>('cartCommand' in input ? '/api/carts/claim' : '/api/holds/claim', input)
export const releasePayment = (input: HoldClaim | CartClaim) =>
  request<{ released: true }>('cartCommand' in input ? '/api/carts/unclaim' : '/api/holds/release', input)
export const getTicket = (operationId: string) =>
  request<KitchenTicket>('/api/holds/' + encodeURIComponent(operationId) + '/ticket')
export const getHolds = () => request<Held[]>('/api/holds')
export const saveHold = (input: HoldInput) => request<Held>('/api/holds', input)
export const discardHold = (operationId: string) => request('/api/holds/discard', { operationId })
type HoldAction = { action: 'hold' | 'resume' | 'discard' | 'ticket'; label: string }
export const reviewHold = (prompt: string) => request<HoldAction>(
  '/api/assistant/hold', { prompt }, 'POST', inferenceTimeout,
)

export const requestBatchLabel = (number: number, input: LabelRequest) =>
  request<BatchLabelJob>('/api/batches/' + number + '/label', input, 'PUT')
export const getBatches = () => request<BatchBook>('/api/batches')
export const reportWaste = (number: number, location: WasteLocation, input: WasteInput) =>
  request<WasteRecord>('/api/batches/' + number + '/waste/' + location, input, 'PUT')
export const decideWaste = (number: number, id: string, decision: WasteDecision) =>
  request<WasteRecord>('/api/batches/' + number + '/waste/' + id + '/decision', { decision }, 'PUT')
export const requestReplenishment = (number: number, input: ReplenishmentInput) =>
  request<Replenishment>('/api/batches/' + number + '/replenishments', input, 'PUT')
export const cancelReplenishment = (number: number, operationId: string) =>
  request<Replenishment>('/api/batches/' + number + '/replenishments/cancel', { operationId }, 'PUT')
export const dispatchBatch = (number: number, input: OutletReceiptInput) =>
  request<BatchPlan>('/api/batches/' + number + '/dispatches', input, 'PUT')
export const receiveBatch = (number: number, receipt: OutletReceiptInput) =>
  request<BatchPlan>('/api/batches/' + number + '/receipts', receipt, 'PUT')
export const saveBatchOutput = (number: number, input: BatchOutputInput) =>
  request<BatchPlan>('/api/batches/' + number + '/output', input, 'PUT')
export const saveBatch = (input: BatchInput) => request<BatchPlan>('/api/batches', input, 'PUT')
export const reviewBatch = (prompt: string) =>
  request<Omit<BatchInput, 'operationId'>>('/api/assistant/batch', { prompt }, 'POST', inferenceTimeout)

export const getRecipes = () => request<Recipe[]>('/api/recipes')
export const saveRecipe = (edit: RecipeEdit) => request<Recipe>('/api/recipes', edit, 'PUT')
export const reviewRecipe = (prompt: string) =>
  request<Omit<RecipeEdit, 'operationId'>>('/api/assistant/recipe', { prompt }, 'POST', inferenceTimeout)

export const runCheck = (id: EvaluationId) =>
  request<EvaluationResult>('/api/assistant/check', { id }, 'POST', inferenceTimeout)

export const getClosing = (period: 'current' | 'previous', day?: string) =>
  request<ClosingView>('/api/closing?' + new URLSearchParams(day ? { day } : { period }))
export const getShortages = () => request<ShortageReport[]>('/api/closing/shortages')
export const decideShortage = (input: ShortageDecision) =>
  request<ShortageReport>('/api/closing/shortages', input, 'PUT')
export const submitClosing = (input: ClosingInput) => request<ClosingRecord>('/api/closing/submit', input, 'PUT')
export const signClosing = (day: string, id: string) => request<ClosingRecord>('/api/closing/sign', { day, id }, 'PUT')
export const putClosingSettings = (settings: ClosingSettings) =>
  request<ClosingSettings>('/api/closing/settings', settings, 'PUT')

export const saveProductionSchedule = (number: number, input: ProductionScheduleInput) =>
  request<BatchPlan>('/api/batches/' + number + '/production', input, 'PUT')

export const getMaterials = () => request<MaterialTotal[]>('/api/materials')
export const receiveMaterial = (input: MaterialReceiptInput) => request<MaterialReceipt>('/api/materials/receipts', input, 'PUT')
