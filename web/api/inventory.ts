import type { InventoryInput, InventoryReview, InventoryView } from '../../shared/inventory'
import { request } from '../request'

export const getInventory = () => request<InventoryView>('/api/inventory')
export async function saveInventory(input: InventoryInput) {
  await request<InventoryReview>('/api/inventory', input, 'PUT')
  return getInventory()
}
