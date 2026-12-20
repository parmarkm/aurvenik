import type { BatchBook, BatchInput, BatchOutputInput, BatchPlan, OutletReceiptInput } from '../../shared/batches'
import type { LabelRequest } from '../../shared/batchLabel'
import type { ProductionScheduleInput } from '../../shared/productionSchedule'
import type { PurchaseInput } from '../../shared/purchases'
import type { Recipe, RecipeEdit } from '../../shared/recipes'
import type { Replenishment, ReplenishmentInput } from '../../shared/replenishment'
import type { WasteInput, WasteLocation, WasteRecord } from '../../shared/waste'

export interface ProductionServices {
  recipes: {
    list(): Promise<Recipe[]>
    save(edit: RecipeEdit): Promise<Recipe>
  }
  batches: {
    day(): string
    read(): Promise<BatchBook>
    save(input: BatchInput): Promise<BatchPlan>
    label(number: number, input: LabelRequest, actor: string): Promise<BatchPlan>
    schedule(number: number, input: ProductionScheduleInput, actor?: string): Promise<BatchPlan>
    receive(number: number, input: OutletReceiptInput, actor?: string): Promise<BatchPlan>
    dispatch(number: number, input: OutletReceiptInput, actor?: string): Promise<BatchPlan>
    complete(number: number, output: number | BatchOutputInput, actor?: string,
      shortageReason?: string, inventoryRevision?: string): Promise<BatchPlan>
  }
  waste: {
    report(number: number, location: WasteLocation, input: WasteInput, actor: string): Promise<WasteRecord>
    decide(number: number, id: string, decision: 'approved' | 'rejected', actor: string): Promise<WasteRecord>
    photo(id: string): Promise<string>
  }
  replenishments: {
    request(number: number, input: ReplenishmentInput): Promise<Replenishment>
    cancel(number: number, id: string): Promise<Replenishment>
  }
  purchases: {
    receive(command: PurchaseInput, actor: string): Promise<BatchPlan>
  }
}
