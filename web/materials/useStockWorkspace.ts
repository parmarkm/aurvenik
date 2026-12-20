import { useState } from 'react'
import { mentionsSupply, supplyPrompt } from '../../shared/supplyPrompt'
import { inventoryPrompt } from '../../shared/inventory'
import { findMaterial, type MaterialItem } from '../../shared/materialCatalog'
import { invoiceDocument } from '../../shared/billPrompt'
import { materialPrompt } from '../../shared/materialPrompt'
import type { CatalogRequest } from '../../shared/catalogPrompt'
import { materialReceiptPrompt } from '../../shared/materials'
import { selected } from './bills/billDraft'
import { alertPrompt } from '../../shared/planning/prompt'
import { routeAlert } from './alerts/routeAlert'
import { pricePrompt } from '../../shared/materialPrices'
import { procurementAccess, procurementPrompt } from '../../shared/procurementPrompt'
import { useDuty, usePermission } from '../StaffGate'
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

const deniedReceipt = 'Material receipt is not assigned to this account at the bakery.'

function routeMaterial(text: string, items: MaterialItem[], nav: Location, forms: ReturnType<typeof useMaterialForms>, canReceive: boolean) {
  if (materialReceiptPrompt(text)) return canReceive ? forms.delivery.fill(text) : nav.notify(deniedReceipt)
  const command = materialPrompt(text)
  if (!command) return nav.notify('Check the request, material name and unit.')
  if (command.action === 'bills') {
    if (!canReceive && command.target.action === 'new') return nav.notify(deniedReceipt)
    if (!command.target.invoice) return nav.go('bills', command.target)
    const document = invoiceDocument(command.target, items)
    if (!document) return nav.notify('Check the items, prices and lot numbers against the material catalogue.')
    return nav.go('bills', { ...command.target, document })
  }
  if (command.action === 'receive') return canReceive ? forms.delivery.open() : nav.notify(deniedReceipt)
  if (command.action === 'issue') return forms.startIssue(command)
  if (command.action === 'add' || 'item' in command) return routeCatalog(command, items, nav, forms.edit)
  nav.go('stock')
  nav.update({ ...initialSearch, kind: command.kind ?? '', filter: command.action === 'catalog' ? 'all' : command.action })
}

function routeCatalog(command: CatalogRequest, items: MaterialItem[], nav: Location, edit: (draft: EditorDraft) => void) {
  if (command.action === 'add') return edit(command)
  const item = selected(items, command.item)
  if (!item) {
    if (command.action === 'edit' && command.fields) return nav.notify('Use one exact material code in your request. No fields were changed.')
    nav.go('stock')
    nav.update({ ...initialSearch, text: command.item })
    return nav.notify('Choose a matching material or enter its exact code.')
  }
  if (command.action === 'view') return nav.view(item)
  if (command.reorderKind && command.reorderKind !== item.kind) {
    return nav.notify('Check the reorder unit. Use grams for ingredients and units for packaging.')
  }
  nav.go('stock')
  edit({ item, fields: command.fields })
}

function showLedger(nav: Location, text: string) {
  nav.update(initialSearch)
  nav.go(/history/i.test(text) ? 'history' : 'stock')
}

function purchaseDenial(command: NonNullable<ReturnType<typeof procurementPrompt>>, canReceive: boolean, review: boolean) {
  const receipt = command.action === 'receive' || (command.action === 'document' && command.kind === 'invoice')
  if (receipt && !canReceive) return deniedReceipt
  if (procurementAccess(command) === 'reviewStock' && !review) return 'Ask an Owner or Executive Chef for this action.'
}

function startPurchase(command: NonNullable<ReturnType<typeof procurementPrompt>>, book: MaterialBook,
  nav: Location, canReceive: boolean, review: boolean) {
  const denial = purchaseDenial(command, canReceive, review)
  return denial ? nav.notify(denial) : routePurchase(command, book, nav)
}

export function useStockWorkspace(book: MaterialBook, refresh: () => void, open: OpenDraft) {
  const canReceive = useDuty('materialReceipt')
  const { items } = book
  const nav = useMaterialLocation()
  const review = usePermission('reviewStock')
  const forms = useMaterialForms(items, refresh, nav)
  function submit(text: string) {
    const supply = supplyPrompt(text)
    if (supply) return canReceive ? nav.go('stock', undefined, supply) : nav.notify(deniedReceipt)
    if (mentionsSupply(text)) return nav.notify('Check your site, material code and quantity.')
    const alert = alertPrompt(text)
    if (alert?.period && !review) return nav.notify('Ask an Owner or Executive Chef to edit the calendar.')
    if (alert) return routeAlert(alert, book, nav)
    const price = pricePrompt(text)
    if (price) return nav.prices(price)
    const command = procurementPrompt(text)
    if (command) return startPurchase(command, book, nav, canReceive, review)
    const intent = inventoryPrompt(text)
    if (intent?.action === 'show') return showLedger(nav, text)
    if (intent) return open(intent)
    return routeMaterial(text, items, nav, forms, canReceive)
  }
  return { ...nav, ...forms, submit }
}

export type Workspace = ReturnType<typeof useStockWorkspace>
