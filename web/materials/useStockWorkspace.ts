import { useState } from 'react'
import { inventoryPrompt } from '../../shared/inventory'
import { findMaterial, type MaterialItem } from '../../shared/materialCatalog'
import { materialPrompt } from '../../shared/materialPrompt'
import { materialReceiptPrompt } from '../../shared/materials'
import { selected } from './bills/billDraft'
import { alertPrompt } from '../../shared/planning/prompt'
import { routeAlert } from './alerts/routeAlert'
import { pricePrompt } from '../../shared/materialPrices'
import { procurementAccess, procurementPrompt } from '../../shared/procurementPrompt'
import { usePermission } from '../StaffGate'
import type { MaterialBook } from '../api'
import { routePurchase } from './routePurchase'
import { useMaterialLocation, type Location } from './useMaterialLocation'
import { pendingMaterial } from './catalogRecovery'
import type { EditorDraft } from './MaterialEditor'
import { pendingIssue } from './issueRecovery'
import type { IssueDraft } from './MaterialIssueForm'
import { useDelivery } from './MaterialReceiptForm'
import type { OpenDraft } from './stockAction'
import { initialSearch } from './StockTable'

export type { Page } from './useMaterialLocation'

function restore(): EditorDraft | undefined {
  const pending = pendingMaterial()
  if (pending) return { pending }
}

function useStockIssues(items: MaterialItem[], refresh: () => void, nav: Location) {
  const [issue, setIssue] = useState<IssueDraft | undefined>(() => {
    const retry = pendingIssue()
    return retry && { ...retry, retry }
  })
  function startIssue(proposal: IssueDraft) {
    const retry = pendingIssue()
    if (retry) return setIssue({ ...retry, retry })
    const item = findMaterial(items, proposal.kind, proposal.name)
    if (!item) return nav.notify('Choose an existing material and check the unit before issuing stock.')
    nav.view(item)
    setIssue({ ...proposal, name: item.name })
  }
  function issued(name: string) {
    setIssue(undefined)
    nav.notify(name + ' issued from stock.')
    refresh()
  }
  return { issue, startIssue, issued, closeIssue: () => setIssue(undefined) }
}

function useMaterialForms(items: MaterialItem[], refresh: () => void, nav: Location) {
  const issues = useStockIssues(items, refresh, nav)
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
  return { editor, edit, saved, delivery, ...issues }
}

function routeMaterial(text: string, items: MaterialItem[], nav: Location, forms: ReturnType<typeof useMaterialForms>) {
  const command = materialPrompt(text)
  if (!command) return nav.notify('Check the request, material name and unit.')
  if (command.action === 'bills') return nav.go('bills', command.target)
  if (command.action === 'receive') return forms.delivery.open()
  if (command.action === 'issue') return forms.startIssue(command)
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

function showLedger(nav: Location, text: string) {
  nav.update(initialSearch)
  nav.go(/history/i.test(text) ? 'history' : 'stock')
}

export function useStockWorkspace(book: MaterialBook, refresh: () => void, open: OpenDraft) {
  const { items } = book
  const nav = useMaterialLocation()
  const review = usePermission('reviewStock')
  const forms = useMaterialForms(items, refresh, nav)
  function submit(text: string) {
    const alert = alertPrompt(text)
    if (alert) return routeAlert(alert, book, nav)
    const price = pricePrompt(text)
    if (price) return nav.prices(price)
    const command = procurementPrompt(text)
    if (command) {
      if (procurementAccess(command) === 'reviewStock' && !review) return nav.notify('Ask an Owner or Executive Chef for this action.')
      return routePurchase(command, book, nav)
    }
    const intent = inventoryPrompt(text)
    if (intent?.action === 'show') return showLedger(nav, text)
    if (intent) return open(intent)
    if (materialReceiptPrompt(text)) return forms.delivery.fill(text)
    return routeMaterial(text, items, nav, forms)
  }
  return { ...nav, ...forms, submit }
}

export type Workspace = ReturnType<typeof useStockWorkspace>
