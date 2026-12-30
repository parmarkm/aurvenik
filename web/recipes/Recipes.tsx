import { AISettingsButton } from '../AISettingsButton'
import { useComposer } from '../PromptRoute'
import { Studio, tabs, useStudio } from '../studio/navigation'
import '../studio/studio.css'
import { Suspense, useState } from 'react'
import { menuKey } from '../../shared/products'
import { RefreshCw, Sparkles } from 'lucide-react'
import type { Recipe } from '../../shared/recipes'
import type { MenuState } from '../products/useMenu'
import { manual, manualPackaging, manualYield, suggested, type Editor, type Proposal } from './draft'
import { Book, RecipeDetails } from './Book'
import { SaleReviewDialog, type Selection, useSelection } from './SaleReview'
import { RecipeEditor } from './RecipeEditor'
import { RecipePrompt } from './RecipePrompt'
import { useRecipes } from './useRecipes'
import { RecipeStock, useStockLookup } from './RecipeStock'
import './recipes.css'

type Props = {
  menu: MenuState; enabled: boolean; settings: () => void
  openMaterial?: (code: string) => void; openBatch?: (productId: string) => void
}
type Header = { ai: boolean; busy: boolean; toggle: () => void; refresh: () => void }

function Header({ ai, busy, toggle, refresh }: Header) {
  return <div className="recipe-heading">
    <h1>Recipes</h1>
    <button className="secondary" onClick={refresh} aria-label="Refresh recipes" disabled={busy}>
      <RefreshCw size={17} className={busy ? 'animate-spin' : ''}/>
    </button>
    <button className="order-toggle" onClick={toggle} aria-expanded={ai} disabled={busy}>
      <Sparkles size={17}/>Recipe AI
    </button>
  </div>
}

function useBook(menu: MenuState) {
  const { cards, save, ...load } = useRecipes(menu.data)
  const [id, select] = useState('')
  const [ai, show] = useComposer('recipe')
  const [editor, edit] = useState<Editor>()
  const [message, notify] = useState('')
  function choose(productId: string) {
    show(false)
    notify('')
    select(productId)
  }
  function open(next: Editor) {
    choose(next.product.id)
    edit(next)
  }
  function saved(recipe: Recipe, retry: boolean) {
    save(recipe, retry)
    notify('Recipe saved.')
    edit(undefined)
  }
  const current = cards.find(card => card.product.id === id) ?? cards[0]
  const selection = useSelection(menu.data.revision, choose)
  return { ...selection, cards, current, choose, ai, show, message, editor, edit, open, saved, ...load }
}

type View = Props & { book: ReturnType<typeof useBook> }

type Navigator = ReturnType<typeof useStudio>

function promptSale(menu: MenuState, book: View['book'], go: Navigator['go']) {
  return ({ action, product }: { action: Selection['mode']; product: string }) => {
    const matches = menu.data.products.filter(p => menuKey(p.name) === product)
    const recipe = book.savedRecipes.find(r => r.productId === matches[0]?.id)
    if (!recipe || matches.length !== 1 || !go('menu')) return false
    book.inspect(recipe, action)
    return true
  }
}

function Assistant({ menu, enabled, settings, book, studio }: View & { studio: Navigator }) {
  const { go } = studio
  const { ai, cards, choose, open } = book
  function lookup(name: string) {
    const matches = cards.filter(card => menuKey(card.product.name) === menuKey(name))
    if (matches.length !== 1) return false
    if (!go('menu')) return false
    choose(matches[0].product.id)
    return true
  }
  function proposal(value: Proposal) {
    if (go('menu')) open(suggested(cards, menu.data.revision, value))
  }
  return <>
    {ai && !enabled && <div className="order-ai setup-ai">
      <p>Look up recipes or change yield and packaging locally. Enable AI for suggestions.</p><AISettingsButton open={settings}/>
    </div>}
    {ai && <RecipePrompt open={proposal} lookup={lookup} trial={studio.prompt} sale={promptSale(menu, book, go)}/>}
  </>
}

function SaleControls({ menu, book }: Pick<View, 'menu' | 'book'>) {
  const hidden = book.savedRecipes.filter(recipe => !book.cards.some(c => c.product.id === recipe.productId))
  return <>
    {!!hidden.length && <details className="mt-3">
      <summary>Sale reviews for archived or resale items</summary>
      {hidden.map(recipe => <button key={recipe.productId} className="secondary" onClick={() => book.inspect(recipe)}>
        {menu.data.products.find(p => p.id === recipe.productId)?.name} · {recipe.productId}</button>)}
    </details>}
    {book.sale && <SaleReviewDialog selection={book.sale} close={() => book.review(undefined)}/>}
  </>
}

function Library(props: View) {
  const studio = useStudio()
  const { page, go, onLeave } = studio
  const { menu, book, openBatch } = props
  const { cards, current, open, choose } = book
  const legacy = cards.flatMap(c => c.recipe ? [{ ...c.recipe, name: c.product.name }] : [])
  return <>
    <Assistant {...props} studio={studio}/>
    <nav aria-label="Recipe views" className="studio-nav">
      {(Object.keys(tabs) as (keyof typeof tabs)[]).map(key =>
        <button key={key} aria-pressed={page.view === key} onClick={() => go(key)}>{tabs[key]}</button>)}
    </nav>
    {page.view === 'menu' && <SaleControls book={book} menu={menu}/>}
    {page.view !== 'menu' ? <Suspense fallback={<p role="status">Loading recipes…</p>}>
      <Studio {...{ page, go, onLeave, legacy }}/>
    </Suspense> : !current ? <p>Add an active bakery batch or made-to-order menu item to create a recipe.</p> :
      <div className="recipe-layout">
      <Book cards={cards} current={current} select={choose}/>
      <RecipeDetails sale={book.inspect} card={current} openBatch={openBatch} open={line => open(manual(current, menu.data.revision, line))}
        editYield={() => open(manualYield(current, menu.data.revision))}
        editPackaging={() => open(manualPackaging(current, menu.data.revision))}/>
    </div>}
  </>
}

export function Recipes(props: Props) {
  const { menu } = props
  const book = useBook(menu)
  const lookup = useStockLookup(props.openMaterial)
  const { pending, failed, reload, ai, show, editor, edit, saved, message } = book
  const busy = menu.loading || pending
  function refresh() {
    book.review(undefined)
    show(false)
    reload()
    lookup.refresh()
    void menu.refresh()
  }
  return <RecipeStock.Provider value={lookup.stock}><main className="workspace-scroll"><div className="workspace-page recipes-page">
    <Header ai={ai} busy={busy} refresh={refresh} toggle={() => show(!ai)}/>
    {message && !busy && !failed && !menu.failed && !ai && <p role="status">{message}</p>}
    {busy ? <p role="status">Loading recipes…</p> : failed || menu.failed ?
      <p role="alert">Could not load recipes. Check your connection and refresh.</p> :
      <Library key={menu.data.revision} {...props} book={book}/>}
    {editor && <RecipeEditor editor={editor} close={() => edit(undefined)} saved={(recipe, retry) => { saved(recipe, retry); lookup.refresh() }}/>}
  </div></main></RecipeStock.Provider>
}
