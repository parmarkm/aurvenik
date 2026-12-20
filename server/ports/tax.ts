import type { CheckInput, RuleInput, TaxBook, TaxRecord, TaxRule } from '../../shared/tax'

export interface TaxService {
  read(): Promise<TaxBook>
  saveRule(input: RuleInput, actor: string): Promise<TaxRule>
  saveCheck(input: CheckInput, actor: string): Promise<TaxRecord>
}
