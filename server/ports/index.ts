import type { PickupService, PreorderSettings } from './preorders'
import type { SandboxUpiService } from './upiSandbox'
import type { DemandDraftService } from './demandDrafts'
import type { PaymentSettingsService } from './paymentSettings'
import type { SaleReturnService } from './returns'
import type { RefundService } from './refunds'
import type { DashboardData } from '../../modules/dashboard'
import type { ActivityPage } from '../../shared/activity'
import type { AdviceInputs, AdviceRow } from '../../shared/advice/types'
import type { Snapshot } from '../../shared/intelligence/report'
import type { Section, Settings } from '../../shared/settings'
import type { StaffDirectory } from './access'
import type { CounterServices } from './counter'
import type { MaterialServices } from './materials'
import type { OtpSettingsStore } from './otpSettings'
import type { CustomerService } from './customers'
import type { AdvanceService, BillingService, PosBillingService } from './billing'
import type { PayablesService } from './payables'
import type { StudioService } from './studio'
import type { SupplyService } from './supply'
import type { WorkforceService } from './workforce'
import type { TaxService } from './tax'
import type { Ledger, Organization } from './organization'
import type { ProductionServices } from './production'

export interface Services extends CounterServices, ProductionServices, MaterialServices {
  activity: { read(query: { search: string; before?: number }): Promise<ActivityPage> }
  company: Organization
  books: Ledger
  tax?: TaxService
  customers?: CustomerService
  otpSettings?: OtpSettingsStore
  payables?: PayablesService
  advances?: AdvanceService
  refunds?: RefundService
  saleReturns?: SaleReturnService
  paymentSettings?: PaymentSettingsService
  preorderSettings?: PreorderSettings
  pickups?: PickupService
  sandboxUpi?: SandboxUpiService
  demandDrafts?: DemandDraftService
  billing?: BillingService
  posBilling?: PosBillingService
  supply?: SupplyService
  studio?: StudioService
  workforce?: WorkforceService
  directory: StaffDirectory
  dashboard: { read(includeSales: boolean, includeMaterials?: boolean): Promise<DashboardData> }
  settings: {
    read(): Promise<Partial<Settings>>
    write<K extends Section>(section: K, value: Settings[K]): Promise<void>
  }
  logos: {
    save(data: Buffer): Promise<{ id: string }>
    read(id: string): Promise<Buffer | undefined>
    has(id: string): Promise<boolean>
  }
  intelligence: {
    clock(): Date
    check(): Promise<Snapshot>
    latest(): Promise<Snapshot | undefined>
  }
  captureForecast(): Promise<{ today: string; asOf: string; rows: AdviceRow[] }>
  productionAdvice(): Promise<AdviceInputs>
  close(): Promise<void>
}

// A counter-only installation needs no optional adapters. The application
// composition root checks a full installation against Services separately.
type RequiredCounter = 'today' | 'checkout' | 'settings' | 'menu' | 'batches' | 'holds' | 'recipes'
export type Installed = Pick<Services, RequiredCounter> & Partial<Omit<Services, RequiredCounter | 'company'>> & {
  company?: Organization & Partial<Ledger>
}
