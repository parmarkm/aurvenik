// Equivalent grams or packaging units. Batch sales can contribute fractional shares.
export type DailyDemand = { code: string; day: string; quantity: number }

export type PlanningDemand = {
  today: string
  sales: DailyDemand[]
  plans: DailyDemand[]
  linkedCodes: string[]
}
