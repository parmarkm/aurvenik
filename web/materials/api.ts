import type { Forecast } from '../../shared/planning/forecast'
import type { PlanningCalendar } from '../../shared/planning/calendar'
import type { ProcurementInput, ProcurementRecord } from '../../shared/procurement'
import type { MaterialSettlement, SettlementInput } from '../../shared/materialSettlement'
import type { MaterialProfileInput } from '../../shared/materialProfile'
import type { MaterialItem, NewMaterial } from '../../shared/materialCatalog'
import type { BillInput, MaterialBill } from '../../shared/materialBills'
import type { MaterialTrace } from '../../shared/materialTrace'
import type { MaterialReceipt, MaterialReceiptInput, MaterialTotal } from '../../shared/materials'
import type { MaterialIssue } from '../../shared/materialIssue'
import type { InventoryMovement, InventoryView } from '../../shared/inventory'
import { request } from '../request'

export const saveProcurement = (input: ProcurementInput) => request<ProcurementRecord>('/api/materials/procurement', input, 'PUT')
export type MaterialBook = { forecast?: Forecast; calendar?: PlanningCalendar; procurement?: ProcurementRecord[]; items: MaterialItem[]; bills: MaterialBill[]; settlements: MaterialSettlement[]; view: InventoryView }
export const getMaterialBook = () => request<MaterialBook>('/api/materials/book')
export const getMaterialCatalog = () => request<MaterialItem[]>('/api/materials/catalog')
export const updateMaterial = (input: MaterialProfileInput) => request<MaterialItem>('/api/materials/profile', input, 'PUT')
export const saveMaterial = (input: NewMaterial) => request<MaterialItem>('/api/materials/catalog', input, 'PUT')
export const getMaterialBills = () => request<MaterialBill[]>('/api/materials/bills')
export const saveMaterialIssue = (input: MaterialIssue) => request<InventoryMovement>('/api/materials/issues', input, 'PUT')
export const saveMaterialSettlement = (input: SettlementInput) => request<MaterialSettlement>('/api/materials/settlements', input, 'PUT')
export const saveMaterialBill = (input: BillInput) => request<MaterialBill>('/api/materials/bills', input, 'PUT')
export const getMaterialTrace = (code: string) => request<MaterialTrace>('/api/materials/trace?' + new URLSearchParams({ code }))
export const getMaterials = () => request<MaterialTotal[]>('/api/materials')
export const receiveMaterial = (input: MaterialReceiptInput) => request<MaterialReceipt>('/api/materials/receipts', input, 'PUT')
