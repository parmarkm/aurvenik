import { useState } from 'react'
import { BookOpen, ChevronRight, Pencil, Plus, Search } from 'lucide-react'
import type { Ingredient, Recipe } from '../../shared/recipes'
import { Preparation, RecipeUse } from './RecipeUse'
import { unitsLabel } from './portion'
import { StockReference } from './RecipeStock'
import { PackagingSummary } from './Packaging'
import { Photo } from '../Photo'
import type { Card } from './draft'

type Library = { cards: Card[]; current: Card; select: (productId: string) => void }
type Details = {
  sale?: (recipe: Recipe) => void
  card: Card; open: (line?: Ingredient) => void; editYield: () => void; editPackaging: () => void
  openBatch?: (productId: string) => void
}

function status({ recipe, product }: Card) {
  const source = product.stockMode === 'made-to-order' ? 'Café' : 'Bakery'
  return source + ' · ' + (!recipe ? 'No recipe' : recipe.yieldUnits ? unitsLabel(recipe.yieldUnits) : 'Set yield')
}

function MenuChoice({ current, cards, select }: Library) {
  return <label className="recipe-choice">Menu item
    <select aria-label="Menu item" value={current.product.id} onChange={event => select(event.target.value)}>
      {cards.map(({ product, recipe }) => <option key={product.id} value={product.id}>
        {product.name} · {status({ product, recipe })}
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
          <span><b>{product.name}</b><small>{status({ product, recipe })}</small></span>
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

function Yield({ card, editYield, openBatch }: Pick<Details, 'card' | 'editYield' | 'openBatch'>) {
  const { product, recipe } = card
  if (!recipe) return null
  const units = recipe.yieldUnits
  const cafe = product.stockMode === 'made-to-order'
  return <>
    <div className="recipe-sum recipe-output">
      <span>Recipe yield <strong>{units ? unitsLabel(units) : 'Not set'}</strong></span>
      <button className="secondary" onClick={editYield}>Set recipe yield</button>
      {units && !cafe && openBatch &&
        <button className="primary" onClick={() => openBatch(product.id)}>Plan batch</button>}
    </div>
    <RecipeUse recipe={recipe} cafe={cafe}/>
  </>
}

function Sample({ product, recipe }: Card) {
  if (!recipe) return null
  if (recipe.revision === 1 && recipe.ingredients[0]?.id === 'sample-coffee-beans') {
    return <p className="recipe-notice">Sample recipe. Check the weights per cup before your first sale.</p>
  }
  if (product.id === 'pineapple' || recipe.ingredients[0]?.id === 'sample-bread-flour') {
    return <p className="recipe-notice">Sample recipe for practice only.</p>
  }
  return null
}

function Empty({ cafe, open }: { cafe: boolean; open: () => void }) {
  return <div className="recipe-new">
    <BookOpen size={32}/>
    <h3>No recipe yet</h3>
    <p>{cafe ? 'Sales currently leave ingredient stock unchanged. Add a recipe to deduct each serving at checkout.' :
      'Set the smallest batch size and the ingredients for that quantity.'}</p>
    <button className="primary" onClick={() => open()}><Plus size={17}/>Create recipe</button>
  </div>
}

export function RecipeDetails({ sale, card, open, editYield, editPackaging, openBatch }: Details) {
  const { product, recipe } = card
  const cafe = product.stockMode === 'made-to-order'
  return <section className="recipe-details" aria-label={product.name + ' ingredients'}>
    <div className="recipe-product">
      <Photo id={product.id} name={product.name}/>
      <div><Preparation cafe={cafe}/><h2>{product.name}</h2>
        <p>{product.category}{recipe && ' · Version ' + recipe.revision}</p>
      </div>
    </div>
    {sale && recipe && <button className="secondary mt-3" onClick={() => sale(recipe)}>Sale review</button>}
    <Sample {...card}/>
    <Yield card={card} editYield={editYield} openBatch={openBatch}/>
    {recipe ? <List lines={recipe.ingredients} edit={open}/> : <Empty cafe={cafe} open={open}/>}
    {recipe && <PackagingSummary lines={recipe.packaging} edit={editPackaging}/>}
  </section>
}
