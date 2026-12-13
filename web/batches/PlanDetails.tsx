import { Photo } from '../Photo'
import { displayDate, type Snapshot } from './model'

export function PlanDetails({ details }: { details: Snapshot }) {
  const { name, quantity, productId, manufactured, expiry, recipeRevision, ingredients } = details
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
    <p>Weights are for one recipe. Scaling to the packet count requires a verified recipe yield.</p>
    <ul>{ingredients.map(line => <li key={line.id}><span>{line.name}</span><b>{line.grams} g</b></li>)}</ul>
  </div>
}
