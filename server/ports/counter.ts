import type { KitchenApproval, KitchenResult, KitchenStatus } from '../../shared/kitchen/progress'
import type { StaffIdentity } from '../../shared/staff'
import type { ReadMemberSetup, ReviewCounterMember, ReviewMemberDiscount } from './members'
import type { CounterTotal, TotalQuery } from '../../shared/counterTotal'
import type { SaleReadiness, ReadinessQuery } from '../../shared/readiness'
import type { RecoverableCart } from '../../shared/carts'
import type { ClosingInput, ClosingRecord, ClosingSettings, ClosingView } from '../../shared/closing'
import type { Checkout, Sale, SalesSummary } from '../../shared/contracts'
import type { AmendHold, CancelHold, Held, HoldClaim, HoldInput } from '../../shared/holds'
import type { CancellationReview, KitchenCancellation, KitchenTicket } from '../../shared/kitchen'
import type { MenuData, MenuEdit } from '../../shared/products'
import type { ShortageDecision, ShortageReport } from '../../shared/shortages'
import type { BatchAllocation, CounterStock, StockChange } from '../../shared/stock'

type Actor = { username: string; admin: boolean }
type CloseReport = Omit<ClosingView, 'accounts'>

export interface CounterServices {
  menu: {
    read(): Promise<MenuData>
    save(edit: MenuEdit): Promise<MenuData>
  }
  readMemberSetup?: ReadMemberSetup
  reviewCounterMember?: ReviewCounterMember
  reviewMemberDiscount?: ReviewMemberDiscount
  reviewCounterTotal?(input: TotalQuery, actor: string): Promise<CounterTotal>
  reviewSaleReadiness?(input: ReadinessQuery, actor?: string): Promise<SaleReadiness>
  checkout(input: Checkout, actor?: string, session?: string): Promise<Sale>
  today(): Promise<SalesSummary>
  holds: {
    kitchen?: {
      queue(user: StaffIdentity): Promise<KitchenStatus[]>
      ticket(number: number, user: StaffIdentity): Promise<KitchenStatus>
      confirm(input: KitchenApproval, user: StaffIdentity): Promise<KitchenResult>
    }
    claim(input: HoldClaim, actor?: string): Promise<{ seconds: number }>
    release(input: HoldClaim): Promise<{ readonly released: true }>
    list(): Promise<Held[]>
    ticket(operationId: string): Promise<KitchenTicket>
    hold(input: HoldInput, actor?: string): Promise<Held>
    amend?(input: AmendHold, actor: string): Promise<Held>
    reviewCancellation?(orderId: string, actor: string): Promise<CancellationReview>
    cancelHeldOrder?(input: CancelHold, actor: string): Promise<KitchenCancellation>
    readCancellation?(key: string, actor: string): Promise<KitchenCancellation>
    discard(operationId: string): Promise<{ operationId: string }>
  }
  carts: {
    list(user: Actor): Promise<RecoverableCart[]>
    recover(input: unknown, user: Actor): Promise<RecoverableCart>
    release(input: unknown, user: Actor): Promise<{ orderId: string; command: string }>
    claim(input: unknown, actor: string): Promise<{ seconds: number }>
    unclaim(input: unknown, actor: string): Promise<{ readonly released: true }>
  }
  stock: {
    read(): Promise<CounterStock>
    reserve(input: StockChange, actor?: string): Promise<{ command: string; allocation: BatchAllocation[] }>
  }
  shortages: {
    list(): Promise<ShortageReport[]>
    decide(input: ShortageDecision, actor: string): Promise<ShortageReport>
  }
  closing: {
    view(previous: boolean): Promise<CloseReport>
    review(day: string): Promise<CloseReport>
    saved(day: string): Promise<ClosingRecord>
    saveSettings(value: ClosingSettings): Promise<ClosingSettings>
    submit(input: ClosingInput, actor: string): Promise<ClosingRecord>
    sign(day: string, actor: string, id: string): Promise<ClosingRecord>
  }
}
