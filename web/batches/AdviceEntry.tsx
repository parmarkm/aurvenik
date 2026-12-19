import { ArrowUpRight, ChartNoAxesCombined } from 'lucide-react'
import type { AdviceRequest } from '../../shared/advice/prompt'
import type { AdviceBook, AdviceRow } from '../../shared/advice/types'
import { useAdvice } from './advice/useAdvice'
import { AdviceDialog } from './advice/AdviceDialog'
import { available, type Basis } from './model'
import './adviceEntry.css'

export type AdviceDraft = { productId: string; quantity: number; revision: string; scenario: AdviceBook['scenario'] }

type Props = {
  selection?: AdviceRequest & { initialId?: string }
  open: () => void
  close: () => void
  enabled: boolean
  openRecipes?: () => void
  draft: (input: AdviceDraft) => void
  data: Basis
  warn: (message: string) => void
}

function summary(rows: AdviceRow[]) {
  const flagged = rows.filter(r => r.pendingShortages?.length || r.lines.some(line => line.short)).length
  const ready = rows.filter(r => r.mode === 'batch' && r.canMake).length
  if (!flagged && !ready) return 'Review sales targets, recipes and available stock'
  const products = ready === 1 ? ' product ready to bake' : ' products ready to bake'
  return ready + products + ' · ' + flagged + ' with shortages'
}

function Entry({ open }: { open: () => void }) {
  const { book, failed } = useAdvice()
  return <button type="button" className="advice-entry" aria-label="Production advice" onClick={open}>
    <ChartNoAxesCombined size={22}/><span><b>Production advice</b>
      <small>{book && !failed ? summary(book.rows) : 'Check today’s sales and stock'}</small>
    </span><ArrowUpRight size={18}/>
  </button>
}

export function AdviceEntry(props: Props) {
  const { selection, data, close, warn } = props
  if (!selection) return <Entry open={props.open}/>
  function draft(row: AdviceRow, book: AdviceBook) {
    const product = available(data).find(item => item.id === row.productId)
    const recipe = data.recipes.find(item => item.productId === row.productId)
    close()
    if (!product || !recipe || recipe.revision !== row.recipeRevision ||
        book.today !== data.today || book.menuRevision !== data.menu.revision) {
      warn('The menu, recipe or day changed. Refresh batches before drafting.')
      return
    }
    props.draft({ productId: product.id, quantity: row.canMake, revision: book.revision, scenario: book.scenario })
  }
  return <AdviceDialog {...selection} enabled={props.enabled} close={close}
    openRecipes={props.openRecipes} draft={draft}/>
}
