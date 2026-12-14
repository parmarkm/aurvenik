import { scaledGrams } from '../../shared/recipeYield'
import { Photo } from '../Photo'
import { displayDate, type Snapshot } from './model'

export function PlanDetails({ details }: { details: Snapshot }) {
  const { name, quantity, productId, manufactured, expiry, recipeRevision, ingredients, yieldUnits } = details
  const units = details.materialUse?.quantity ?? quantity
  const description = details.materialUse ? 'Stock deducted for ' + units + ' units' : 'Requirements for ' + units + ' planned units'
  return <div className="batch-details">
    <div className="batch-product">
      <Photo id={productId} name={name}/>
      <div><h3>{name}</h3><p>{quantity} {quantity === 1 ? 'packet' : 'packets'} planned</p></div>
    </div>
    <div className="batch-dates">
      <div>Manufacture<strong>{displayDate(manufactured)}</strong></div>
      <div>Projected expiry<strong>{displayDate(expiry)}</strong></div>
    </div>
    <div className="batch-recipe"><b>Ingredients</b><span>Recipe v{recipeRevision}</span></div>
    <p>{yieldUnits ? description + ', using a recipe yield of ' + yieldUnits +
      '. Each ingredient is rounded up to a whole gram.' : 'Weights are for one recipe. Scaling to the packet count requires a verified recipe yield.'}</p>
    {!yieldUnits && <p className="batch-note">Ingredient stock won’t be deducted. Set a recipe yield before creating a new plan to track grams.</p>}
    <ul>{ingredients.map(line => <li key={line.id}><span>{line.name}</span><b>{yieldUnits ? scaledGrams(line.grams, units, yieldUnits) : line.grams} g</b></li>)}</ul>
    {!!details.packaging?.length && <>
      <b>Packaging for {units} units</b>
      <ul>{details.packaging.map(line => <li key={line.name}><span>{line.name}</span><b>{line.units * units} units</b></li>)}</ul>
    </>}
  </div>
}
