import { useEffect, useRef, useState } from 'react'
import { browsePrompt, type BrowsePrompt } from '../../shared/browsePrompt'
import { menuStockPrompt } from '../../shared/menuStockPrompt'
import { menuKey, type MenuData } from '../../shared/products'
import { ApiError, reviewItem } from '../api'
import { Prompt } from '../Prompt'
import type { Item } from './editor'
import { ruleLocked } from './stockRules'

type Props = {
  data: MenuData
  open: (item: Item) => void
  lookup: (query: Extract<BrowsePrompt, { task: 'menu' }>) => void
}

function useProposal({ data, open }: Pick<Props, 'data' | 'open'>) {
  const [text, set] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const request = useRef(0)
  useEffect(() => () => { request.current++ }, [])
  function change(value: string) {
    request.current++
    set(value)
    wait(false)
    warn('')
  }
  async function propose(instructions: string) {
    const id = ++request.current
    wait(true)
    try {
      const proposal = await reviewItem(instructions, data.revision)
      if (request.current === id) open(proposal)
    } catch (err) {
      if (request.current === id) warn(err instanceof ApiError ? err.message : 'AI unavailable. Edit manually or retry.')
    } finally { if (request.current === id) wait(false) }
  }
  return { text, busy, error, change, propose, warn }
}

type StockPrompt = NonNullable<ReturnType<typeof menuStockPrompt>>

function reviewStock({ data, open }: Pick<Props, 'data' | 'open'>, target: StockPrompt) {
  const { stockMode } = target
  const item = data.products.find(product => 'barcode' in target
    ? product.barcode === target.barcode : menuKey(product.name) === menuKey(target.name))
  if (!item) return 'barcode' in target ? 'No item has this barcode. Check the digits or refresh the menu.'
    : 'No item has this name. Check the full name or refresh the menu.'
  if (stockMode && stockMode !== (item.stockMode ?? 'batch') && ruleLocked(data, item.id)) {
    return 'A batch or purchase already exists for this item. Its stock rule is locked.'
  }
  open(stockMode ? { ...item, stockMode } : item)
}

export function MenuPrompt({ lookup, ...editor }: Props) {
  const { propose, warn, ...state } = useProposal(editor)
  function submit(instructions: string) {
    const browse = browsePrompt(instructions)
    if (browse?.task === 'menu') return lookup(browse)
    const stock = menuStockPrompt(instructions)
    if (stock) return warn(reviewStock(editor, stock) ?? '')
    if (/\bstock rule\b|\bedit (?:barcode|item)\b/i.test(instructions)) {
      return warn('Use the full item name or barcode. Try “Set stock rule for item Lime Soda to bought for resale”.')
    }
    void propose(instructions)
  }
  return <RequestBox {...state} submit={submit}/>
}

type Request = { text: string; busy: boolean; error: string; change: (s: string) => void; submit: (text: string) => void }

function RequestBox({ text, busy, error, change, submit }: Request) {
  return <div className="order-ai">
    <Prompt task="menu" label="Menu instructions" placeholder="Add Mango Tart in Desserts for ₹95"
      action="Review change" value={text} busy={busy} change={change} submit={submit}/>
    <p>Try “Edit item Cappuccino” or “Set Cappuccino to ₹130”. Review changes before saving.</p>
    {error && <p role="alert">{error}</p>}
  </div>
}
