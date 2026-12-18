import { useState } from 'react'
import { inventoryPrompt } from '../../shared/inventory'
import type { MaterialItem } from '../../shared/materialCatalog'
import { materialPrompt, type BillTarget } from '../../shared/materialPrompt'
import { materialReceiptPrompt } from '../../shared/materials'
import { selected } from './bills/billDraft'
import { pendingPurchaseBill } from './bills/pending'
import { pendingMaterial } from './catalogRecovery'
import type { EditorDraft } from './MaterialEditor'
import { useDelivery } from './MaterialReceiptForm'
import type { OpenDraft } from './stockAction'
import { initialSearch } from './StockTable'

function restore(): EditorDraft | undefined {
  const pending = pendingMaterial()
  if (pending) return { pending }
}

export type Page = 'stock' | 'bills' | 'history'

function useLocation() {
  const [page, setPage] = useState<Page>(() => pendingPurchaseBill() ? 'bills' : 'stock')
  const [code, select] = useState('')
  const [query, update] = useState(initialSearch)
  const [bill, setBill] = useState<{ key: number; target?: BillTarget }>({ key: 0 })
  const [message, notify] = useState('')
  function go(next: Page, target?: BillTarget) {
    notify('')
    select('')
    setPage(next)
    if (next === 'bills') setBill(prev => ({ key: prev.key + 1, target }))
  }
  function view(item: MaterialItem) {
    go('stock')
    select(item.code)
  }
  return { page, go, view, code, query, update, bill, message, notify }
}

function useMaterialForms(items: MaterialItem[], refresh: () => void, nav: ReturnType<typeof useLocation>) {
  const [editor, edit] = useState(restore)
  function saved(item: MaterialItem) {
    edit(undefined)
    nav.view(item)
    nav.notify(item.name + ' · ' + item.code + ' saved.')
    refresh()
  }
  const delivery = useDelivery(items, name => {
    const item = selected(items, name)
    if (item) nav.view(item)
    else {
      nav.go('stock')
      nav.update({ ...initialSearch, text: name })
    }
    nav.notify(name + ' receipt recorded.')
    refresh()
  })
  return { editor, edit, saved, delivery }
}

function routeMaterial(text: string, items: MaterialItem[], nav: ReturnType<typeof useLocation>, forms: ReturnType<typeof useMaterialForms>) {
  const command = materialPrompt(text)
  if (!command) return nav.notify('Check the request, material name and unit.')
  if (command.action === 'bills') return nav.go('bills', command.target)
  if (command.action === 'add') return forms.edit(command)
  nav.go('stock')
  if ('item' in command) {
    const item = selected(items, command.item)
    if (item) return command.action === 'edit' ? forms.edit({ item }) : nav.view(item)
    nav.update({ ...initialSearch, text: command.item })
    return nav.notify('Choose a matching material or enter its exact code.')
  }
  nav.update({ ...initialSearch, kind: command.kind ?? '', filter: command.action === 'catalog' ? 'all' : command.action })
}

export function useStockWorkspace(items: MaterialItem[], refresh: () => void, open: OpenDraft) {
  const nav = useLocation()
  const forms = useMaterialForms(items, refresh, nav)
  function submit(text: string) {
    const intent = inventoryPrompt(text)
    if (intent?.action === 'show') {
      nav.update(initialSearch)
      return nav.go(/history/i.test(text) ? 'history' : 'stock')
    }
    if (intent) return open(intent)
    if (materialReceiptPrompt(text)) return forms.delivery.fill(text)
    return routeMaterial(text, items, nav, forms)
  }
  return { ...nav, ...forms, submit }
}

export type Workspace = ReturnType<typeof useStockWorkspace>
