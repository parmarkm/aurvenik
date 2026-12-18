import { useState } from 'react'
import { BookOpen, ChevronRight, Pencil, Plus, Search } from 'lucide-react'
import type { Ingredient } from '../../shared/recipes'
import { StockReference } from './RecipeStock'
import { PackagingSummary } from './Packaging'
import { Photo } from '../Photo'
import type { Card } from './draft'

type Library = { cards: Card[]; current: Card; select: (productId: string) => void }
type Details = { card: Card; open: (line?: Ingredient) => void; editYield: () => void; editPackaging: () => void }

function MenuChoice({ current, cards, select }: Library) {
  return <label className="recipe-choice">Menu item
    <select aria-label="Menu item" value={current.product.id} onChange={event => select(event.target.value)}>
      {cards.map(({ product, recipe }) => <option key={product.id} value={product.id}>
        {product.name}{recipe ? '' : ' · No recipe'}
      </option>)}
    </select>
  </label>
}

export function Book(props: Library) {
  const { current, cards, select } = props
  const [query, search] = useState('')
  const term = query.trim().toLowerCase()
  const visible = cards.filter(({ product }) => product.name.toLowerCase().includes(term))
  return <>
    <MenuChoice {...props}/>
    <aside className="recipe-book" aria-label="Recipe list">
      <div className="search-box"><Search size={17}/>
        <input placeholder="Search menu items" aria-label="Search recipe items" value={query}
          onChange={event => search(event.target.value)}/>
      </div>
      <div className="recipe-items">
        {visible.map(({ product, recipe }) => <button key={product.id} aria-pressed={current.product.id === product.id}
          aria-label={product.name + ' recipe'} onClick={() => select(product.id)}>
          <Photo id={product.id} name={product.name}/>
          <span><b>{product.name}</b><small>{recipe ? 'Recipe saved' : 'No recipe'}</small></span>
          <ChevronRight size={16}/>
        </button>)}
        {!visible.length && <p>No matching items.</p>}
      </div>
    </aside>
  </>
}

function List({ lines, edit }: { lines: Ingredient[]; edit: (line: Ingredient) => void }) {
  const grams = lines.reduce((sum, item) => sum + item.grams, 0)
  return <>
    <ul className="recipe-lines">
      {lines.map(line => <li key={line.id}>
        <div className="recipe-material">{line.name}<StockReference name={line.name} kind="ingredient" link/></div>
        <b>{line.grams} g</b>
        <button aria-label={'Edit ' + line.name} onClick={() => edit(line)}><Pencil size={16}/></button>
      </li>)}
    </ul>
    <div className="recipe-sum">Total ingredient weight <strong>{grams.toLocaleString('en-IN')} g</strong></div>
  </>
}

function Yield({ units, edit }: { units?: number; edit: () => void }) {
  return <>
    <div className="recipe-sum">
      <span>Recipe yield <strong>{units ? units + (units === 1 ? ' unit' : ' units') : 'Not set'}</strong></span>
      <button className="secondary" onClick={edit}>Set recipe yield</button>
    </div>
    {!units && <p className="recipe-yield-help">Set a yield so production can deduct ingredients from stock.</p>}
  </>
}

function SaleNotice({ product, recipe }: Card) {
  return <>
    {recipe?.revision === 1 && recipe.ingredients[0]?.id === 'sample-coffee-beans' &&
      <p className="recipe-notice">Sample recipe. Check the weights per cup before your first sale.</p>}
    {product.stockMode === 'made-to-order' && <p className="recipe-yield-help">
      {!recipe ? 'Add a recipe to track materials at checkout.' : recipe.yieldUnits
        ? 'Each sale deducts ingredients and packaging according to this recipe.'
        : 'Set the recipe yield before selling this item.'}
    </p>}
  </>
}

export function RecipeDetails({ card: { product, recipe }, open, editYield, editPackaging }: Details) {
  return <section className="recipe-details" aria-label={product.name + ' ingredients'}>
    <div className="recipe-product">
      <Photo id={product.id} name={product.name}/>
      <div><p>{product.category}</p><h2>{product.name}</h2>
        {recipe && <p>Version {recipe.revision} · {recipe.ingredients.length} {recipe.ingredients.length === 1 ? 'ingredient' : 'ingredients'}</p>}
      </div>
    </div>
    {recipe && (product.id === 'pineapple' || recipe.ingredients[0]?.id === 'sample-bread-flour') && <p className="recipe-notice">Sample recipe for practice only.</p>}
    <SaleNotice product={product} recipe={recipe}/>
    {recipe && <Yield units={recipe.yieldUnits} edit={editYield}/>}
    {recipe ? <List lines={recipe.ingredients} edit={open}/> :
      <div className="recipe-new">
        <BookOpen size={32}/>
        <h3>No recipe yet</h3>
        <p>Enter ingredients in grams or ask AI for a draft.</p>
        <button className="primary" onClick={() => open()}><Plus size={17}/>Create recipe</button>
      </div>}
    {recipe && <PackagingSummary lines={recipe.packaging} edit={editPackaging}/>}
  </section>
}
