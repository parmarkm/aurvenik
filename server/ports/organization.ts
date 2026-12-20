import type { Books, BookEntry, BookInput } from '../../shared/books'
import type { Company, CompanyInput } from '../../shared/company'
import type { Directory } from '../../shared/directory'
import type { MappingPreview } from '../../shared/mapping'
import type { ProfileInput, ProfileRecord, ProfileSnapshot } from '../../shared/profile'
import type { Registration, RegistrationInput } from '../../shared/registration'
import type { Site, SiteInput } from '../../shared/site'
import type { BrandInput, TradingBrand } from '../../shared/tradingBrand'

export interface Ledger {
  books(): Promise<Books>
  saveBook(command: BookInput, actor: string): Promise<BookEntry>
}

export interface Organization {
  read(): Promise<Company | null>
  create(command: CompanyInput, actor: string): Promise<Company>
  profile(): Promise<ProfileSnapshot>
  saveProfile(command: ProfileInput, actor: string, external?: Directory): Promise<ProfileRecord>
  documents(): Promise<ProfileRecord[]>
  document(revision: number): Promise<{ file: string } | undefined>
  brand(): Promise<TradingBrand | null>
  linkBrand(command: BrandInput, actor: string): Promise<TradingBrand>
  sites(): Promise<Site[]>
  addSite(command: SiteInput, actor: string): Promise<Site>
  registrations(): Promise<Registration[]>
  recordRegistration(command: RegistrationInput, actor: string): Promise<Registration>
  previewMapping(page?: number): Promise<MappingPreview>
}
