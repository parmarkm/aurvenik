import { useMemberCheck } from './membership/useMemberCheck'
import { forgetStockCart, reservedCart, useStockReservation } from './useStockReservation'
import { pendingCashKey, restoreCash, type Payment } from './useCheckoutSubmission'
import { useTotalReview } from './pricing/useTotalReview'
import { usePayment } from './usePayment'
import type { RecoverableCart } from '../shared/carts'
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import type { Checkout, OrderItem } from '../shared/contracts'
import { setQuantity, type Basket } from '../shared/basket'
import type { Held } from '../shared/holds'
import type { MenuProduct } from '../shared/products'
import type { MenuState } from './products/useMenu'
import { useAmendment } from './holds/useAmendment'
import { heldDraft } from './holds/pending'
import { newId } from './operation'
import { sum } from './format'

function initialOrder(service: Checkout['service'], menuRevision: number): Checkout {
  const stored = sessionStorage.getItem(pendingCashKey())
  if (stored) return restoreCash(stored).draft
  return heldDraft() ?? reservedCart() ?? { items: [], service, menuRevision, operationId: newId() }
}

function adjust(order: Checkout, productId: string, by: number): Checkout {
  const quantity = order.items.find(item => item.productId === productId)?.quantity ?? 0
  const target = Math.min(99, Math.max(0, quantity + by))
  const basket = setQuantity({ items: order.items, service: order.service }, productId, target)
  return { ...order, ...basket }
}

function orderedLine(item: OrderItem, products: MenuProduct[]) {
  const product = products.find(p => p.id === item.productId)
  if (!product) return { ...item, name: 'Unavailable item', price: 0, active: false }
  const { name, price, active } = product
  return { ...item, name, price, active }
}

function useBasketDefaults(
  defaultService: Checkout['service'], revision: number, payment: Payment,
  setOrder: Dispatch<SetStateAction<Checkout>>,
) {
  useEffect(() => {
    setOrder(previous => previous.items.length || previous.service === defaultService
      ? previous : { ...previous, service: defaultService })
  }, [defaultService, setOrder])
  useEffect(() => {
    if (payment !== 'editing') return
    setOrder(previous => previous.menuRevision === revision
      ? previous : { ...previous, menuRevision: revision })
  }, [revision, payment, setOrder])
}

function useBasket(defaultService: Checkout['service'], menu: MenuState) {
  const [order, setOrder] = useState(() => initialOrder(defaultService, menu.data.revision))
  const [held, setHeld] = useState<Held>()
  const resumed = held?.operationId === order.operationId ? held : undefined
  const release = () => {
    if (menu.data.stock) menu.refreshStock()
    forgetStockCart()
    setOrder(initialOrder(defaultService, menu.data.revision))
  }
  const payment = usePayment(order, release, resumed)
  function accept(item: Held) {
    const { operationId, items, service } = item
    if (item.revision && menu.data.stock) menu.refreshStock()
    setHeld(item)
    setOrder({ operationId, items, service, menuRevision: menu.data.revision })
  }
  function resume(item: Held) {
    if (order.items.length || resumed || payment.payment !== 'editing') return
    accept(item)
  }
  const kitchen = useAmendment(resumed, order, accept)
  useBasketDefaults(defaultService, menu.data.revision, payment.payment, setOrder)
  return { order, setOrder, payment, resume, resumed, release, kitchen }
}

function serviceEditor(
  { order, setOrder }: ReturnType<typeof useBasket>, stock: ReturnType<typeof useStockReservation>, saveCart: boolean,
) {
  return (service: Checkout['service']) => {
    if (stock.busy || stock.pending || service === order.service) return
    if (saveCart && order.items.length) return stock.apply({ ...order, service })
    setOrder({ ...order, service })
  }
}

function editQuantity(
  { order, setOrder, resumed }: ReturnType<typeof useBasket>, stock: ReturnType<typeof useStockReservation>,
  heldStock: boolean, saveCart: boolean, tracks: (items: OrderItem[]) => boolean,
) {
  return (productId: string, by: number, scan?: number) => {
    if (stock.busy || stock.pending) return
    const line = order.items.find(item => item.productId === productId)
    const changingHeldLine = resumed && line && line.quantity + by > 0
    if (heldStock && !changingHeldLine) return
    if (!changingHeldLine && (saveCart || tracks(order.items) || tracks([{ productId, quantity: 1 }]))) {
      stock.apply(adjust(order, productId, by), scan)
      return
    }
    setOrder(previous => adjust(previous, productId, by))
  }
}

function cartEdits(
  basket: ReturnType<typeof useBasket>,
  menu: MenuState, stock: ReturnType<typeof useStockReservation>, heldStock: boolean,
) {
  const { order, setOrder, payment, resumed } = basket
  const saveCart = !!menu.data.cartRecovery && !resumed
  const stockBusy = stock.busy || !!stock.pending
  const tracks = (items: OrderItem[]) => items.some(item => menu.data.stock?.[item.productId])
  const change = editQuantity(basket, stock, heldStock, saveCart, tracks)
  const apply = (base: Checkout, target: Basket, batch?: number) => {
    if (payment.payment !== 'editing' || stockBusy || heldStock || base !== order) return
    if (saveCart || batch || tracks(order.items) || tracks(target.items)) { stock.apply({ ...order, ...target }, batch); return }
    setOrder(previous => previous === base ? { ...previous, ...target } : previous)
  }
  const setService = serviceEditor(basket, stock, saveCart)
  return { change, apply, setService, clear: () => apply(order, { items: [], service: order.service }) }
}

export function useOrder(defaultService: Checkout['service'], menu: MenuState) {
  const basket = useBasket(defaultService, menu)
  const { order, setOrder, payment, kitchen, ...holds } = basket
  const priceLine = (item: OrderItem) => orderedLine(item, menu.data.products)
  const menuLines = order.items.map(priceLine)
  const stock = useStockReservation(setOrder, menu.refreshStock, holds.release)
  const tracks = (items: OrderItem[]) => items.some(item => menu.data.stock?.[item.productId])
  const heldStock = !!holds.resumed && tracks(holds.resumed.items)
  const stockBusy = stock.busy || !!stock.pending
  const pending = stockBusy || kitchen.changed || !!kitchen.dialog
  const unavailable = menuLines.some(line => !line.active)
  const editable = !pending && !unavailable && payment.payment === 'editing' && !payment.sandbox?.command
  const member = useMemberCheck(order, holds.resumed, editable && !payment.receipt, payment.customerLinked)
  const checkoutBlocked = pending || member.blocked || !!member.view.busy
  const pricing = useTotalReview(order, holds.resumed, editable && !!menuLines.length && !member.view.selected)
  const total = member.result?.total
  const lines = menuLines.map(line => {
    const discount = total?.lines.find(item => item.productId === line.productId)?.saving
    return { ...line, ...(discount !== undefined && { discount }) }
  })
  const extension: { kitchen?: typeof kitchen; pricing?: typeof pricing; member?: typeof member } = { kitchen, pricing, member }
  const edits = cartEdits(basket, menu, stock, heldStock)
  const recover = (cart: RecoverableCart) => stock.recover(cart, menu.data.revision)

  const draft = { ...order }
  delete draft.member
  const { inspect, ...paymentControls } = payment
  const review: { inspect?: () => void } = { inspect: () => { if (!checkoutBlocked) inspect?.(member.charge) } }
  return {
    ...draft as Omit<typeof draft, 'member'>, ...paymentControls, ...holds, ...extension, recover, resetCart: holds.release, lines, priceLine, menu, unavailable,
    amount: total?.payable ?? sum(menuLines), ...edits, ...review,
    cancel: () => {
      if (payment.payment === 'stock-rejected' && payment.memberIssue) member.invalidate?.()
      payment.cancel()
    },
    confirm: async (choice?: Parameters<typeof payment.confirm>[0]) => {
      if (!checkoutBlocked) return payment.confirm(choice, member.charge)
    },
    count: lines.reduce((count, line) => count + line.quantity, 0),
    draft: order, stock, stockBusy, heldStock, checkoutBlocked,
  }
}

export type Order = ReturnType<typeof useOrder>
