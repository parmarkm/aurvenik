import type { BatchPlan } from '../../shared/batches'
import { scaledGrams } from '../../shared/recipeYield'
import { PlanBarcode } from './PlanBarcode'
import { PlanDetails } from './PlanDetails'
import { PurchaseDetails } from './PurchaseDetails'
import { displayDate, planNumber } from './model'

function ProductionLabel({ plan }: { plan: BatchPlan }) {
  const { output, ingredients, yieldUnits, materialUse } = plan
  if (!output) return null
  const units = materialUse && yieldUnits ? materialUse.quantity : undefined
  return <section className="batch-details" aria-label="Batch label">
    <div className="batch-recipe"><b>Batch label</b><span>Recipe v{plan.recipeRevision}</span></div>
    <h3>{plan.name}</h3>
    <p>{output.quantity} {output.quantity === 1 ? 'unit' : 'units'} produced</p>
    <div className="batch-dates">
      <div>Manufactured<strong>{displayDate(output.manufactured)}</strong></div>
      <div>Expiry<strong>{displayDate(output.expiry)}</strong></div>
    </div>
    <b>Ingredients</b>
    <p>{units ? 'Stock deducted for ' + units + (units === 1 ? ' unit' : ' units') : 'Recipe weights for one recipe'}</p>
    <ul>{ingredients.map(line => <li key={line.id}><span>{line.name}</span>
      <b>{units && yieldUnits ? scaledGrams(line.grams, units, yieldUnits) : line.grams} g</b></li>)}</ul>
  </section>
}

function Details({ plan }: { plan: BatchPlan }) {
  if (plan.purchase) return <PurchaseDetails name={plan.name} barcode={plan.purchase.barcode}
    input={{ ...plan, lot: plan.purchase.lot }}/>
  return plan.output ? <ProductionLabel plan={plan}/> : <PlanDetails details={plan}/>
}

export function BatchSlip({ plan, today }: { plan: BatchPlan; today: string }) {
  return <div className="plan-slip" data-print-ticket>
    <h3>Practice only · {planNumber(plan.number)}</h3>
    <Details plan={plan}/>
    <div className="ticket-code">
      <PlanBarcode number={plan.number}/>
      <p>{plan.output && plan.output.expiry < today ? 'Expired. Scan in Batches to check the physical stock.'
        : plan.purchase ? 'Scan at POS to reserve one unit from this lot.'
        : plan.output ? 'Scan at POS after outlet receipt.' : 'Plan only. Confirm output for the batch label.'}</p>
    </div>
  </div>
}
