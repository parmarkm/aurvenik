import type { InventoryMovement, InventoryReview, InventoryView } from '../../modules/inventory'
import type { InventoryInput } from '../../shared/inventory'
import type { BillInput, MaterialBill } from '../../shared/materialBills'
import type { MaterialItem, NewMaterial } from '../../shared/materialCatalog'
import type { MaterialIssue } from '../../shared/materialIssue'
import type { MaterialProfileInput } from '../../shared/materialProfile'
import type { MaterialReceipt, MaterialReceiptInput, MaterialTotal } from '../../shared/materials'
import type { MaterialSettlement, SettlementInput } from '../../shared/materialSettlement'
import type { MaterialTrace } from '../../shared/materialTrace'
import type { CalendarInput, PlanningCalendar } from '../../shared/planning/calendar'
import type { Forecast } from '../../shared/planning/forecast'
import type { ProcurementInput, ProcurementRecord } from '../../shared/procurement'

export interface MaterialsSnapshot {
  items: MaterialItem[]
  bills: MaterialBill[]
  view: InventoryView
  settlements: MaterialSettlement[]
  procurement: ProcurementRecord[]
  calendar: PlanningCalendar
  forecast: Forecast
}

export interface MaterialServices {
  inventory: {
    read(): Promise<InventoryView>
    save(input: InventoryInput, actor: string): Promise<InventoryReview>
  }
  materials: {
    totals(): Promise<MaterialTotal[]>
    receive(input: MaterialReceiptInput, actor: string): Promise<MaterialReceipt>
  }
  materialCatalog: {
    read(): Promise<MaterialItem[]>
    update(input: MaterialProfileInput, actor: string): Promise<MaterialItem>
    add(input: NewMaterial, actor: string): Promise<MaterialItem>
  }
  materialBook(): Promise<MaterialsSnapshot>
  procurement: {
    read(): Promise<ProcurementRecord[]>
    save(command: ProcurementInput, actor: string): Promise<ProcurementRecord>
  }
  planningCalendar: {
    read(): Promise<PlanningCalendar>
    save(command: CalendarInput, actor: string): Promise<PlanningCalendar>
  }
  materialSettlements: {
    read(): Promise<MaterialSettlement[]>
    save(command: SettlementInput, actor: string): Promise<MaterialSettlement>
  }
  materialBills: {
    read(): Promise<MaterialBill[]>
    receive(command: BillInput, actor: string): Promise<MaterialBill>
  }
  materialIssues: {
    save(command: MaterialIssue, actor: string): Promise<InventoryMovement>
  }
  materialTrace: { read(code: string): Promise<MaterialTrace> }
}
