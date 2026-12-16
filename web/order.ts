import { forgetStockCart, reservedCart, useStockReservation } from './useStockReservation'
import { pendingCashKey, useCheckoutSubmission, type Payment } from './useCheckoutSubmission'
import { useEffect, useState } from 'react'
import { checkoutSchema, type Checkout, type OrderItem, type Sale } from '../shared/contracts'
import { setQuantity, type Basket } from '../shared/basket'
import type { Held } from '../shared/holds'
import type { MenuProduct } from '../shared/products'
import type { MenuState } from './products/useMenu'
import { useClaim } from './holds/useClaim'
import { heldDraft } from './holds/pending'
import { newId } from './operation'
import { ApiError, getHolds, getMenu } from './api'
import { sum } from './format'

function initialOrder(service: Checkout['service'], menuRevision: number): Checkout {
  const stored = sessionStorage.getItem(pendingCashKey())
  if (stored) return checkoutSchema.parse(JSON.parse(stored))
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

function confirmPrice(
  order: Checkout, change: (state: Payment) => void, acquire: () => Promise<boolean>,
  explain: (message: string) => void, resumed?: Held,
) {
  return async () => {
    change('checking')
    try {
      if (resumed && !(await getHolds()).some(item => item.operationId === resumed.operationId)) {
        return change('rejected')
      }
      const menu = await getMenu()
      if (menu.revision !== order.menuRevision) return change('stale')
      if (resumed && !await acquire()) return change('unavailable')
      change('confirm')
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        explain(error.message)
        return change('stock-rejected')
      }
      change('stale')
    }
  }
}

function usePayment(order: Checkout, reset: () => void, resumed?: Held) {
  const [payment, setPayment] = useState<Payment>(() => sessionStorage.getItem(pendingCashKey()) ? 'retry' : 'editing')
  const [receipt, setReceipt] = useState<Sale | null>(null)
  const claim = useClaim(order, payment === 'confirm', () => setPayment('unavailable'))
  const { pay: submit, stockIssue, explain } = useCheckoutSubmission(claim.payload, setPayment, paid => {
    claim.clear()
    setReceipt(paid)
    reset()
    setPayment('editing')
  })

  function pay() {
    if (payment === 'retry' || (payment === 'confirm' && claim.ready())) return submit()
  }

  function cancel() {
    claim.cancel()
    if (payment === 'rejected') reset()
    setPayment('editing')
    setReceipt(null)
  }

  return { payment, receipt, pay, stockIssue, confirm: confirmPrice(order, setPayment, claim.acquire, explain, resumed), cancel }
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
  function resume(item: Held) {
    if (order.items.length || resumed || payment.payment !== 'editing') return
    const { operationId, items, service } = item
    setHeld(item)
    setOrder({ operationId, items, service, menuRevision: menu.data.revision })
  }
  useEffect(() => {
    setOrder(previous => previous.items.length || previous.service === defaultService
      ? previous : { ...previous, service: defaultService })
  }, [defaultService])
  useEffect(() => {
    if (payment.payment !== 'editing') return
    setOrder(previous => previous.menuRevision === menu.data.revision
      ? previous : { ...previous, menuRevision: menu.data.revision })
  }, [menu.data.revision, payment.payment])
  return { order, setOrder, payment, resume, resumed, release }
}

export function useOrder(defaultService: Checkout['service'], menu: MenuState) {
  const { order, setOrder, payment, ...holds } = useBasket(defaultService, menu)
  const priceLine = (item: OrderItem) => orderedLine(item, menu.data.products)
  const lines = order.items.map(priceLine)
  const stock = useStockReservation(target => { setOrder(target); menu.refreshStock() }, menu.refreshStock)
  const tracks = (items: OrderItem[]) => items.some(item => menu.data.stock?.[item.productId])
  const heldStock = !!holds.resumed && tracks(holds.resumed.items)
  const stockBusy = stock.busy || !!stock.pending
  const checkoutBlocked = stockBusy
  function change(productId: string, by: number, scan?: number) {
    if (stockBusy || heldStock) return
    if (tracks(order.items) || menu.data.stock?.[productId]) {
      stock.apply(adjust(order, productId, by), scan)
      return
    }
    setOrder(previous => adjust(previous, productId, by))
  }
  const apply = (base: Checkout, target: Basket, batch?: number) => {
    if (payment.payment !== 'editing' || stockBusy || heldStock || base !== order) return
    if (batch || tracks(order.items) || tracks(target.items)) { stock.apply({ ...order, ...target }, batch); return }
    setOrder(previous => previous === base ? { ...previous, ...target } : previous)
  }
  const setService = (service: Checkout['service']) => setOrder({ ...order, service })

  return {
    ...order, ...payment, ...holds, lines, priceLine, menu, unavailable: lines.some(line => !line.active),
    amount: sum(lines), change, setService,
    count: lines.reduce((count, line) => count + line.quantity, 0),
    draft: order, apply, stock, stockBusy, heldStock, checkoutBlocked, clear: () => apply(order, { items: [], service: order.service }),
  }
}

export type Order = ReturnType<typeof useOrder>
