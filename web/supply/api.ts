import type { SupplyBook, SupplyEntry, SupplyInput } from '../../shared/supply'
import { request } from '../request'

const endpoint = '/api/materials/supply'
export type Evidence = NonNullable<SupplyInput['evidence']>

export const readSupply = () => request<SupplyBook>(endpoint)
export const saveSupply = (input: SupplyInput) => request<SupplyEntry>(endpoint, input, 'PUT')
export const readEvidence = (id: string) => request<Evidence>(endpoint + '/' + encodeURIComponent(id) + '/file')
