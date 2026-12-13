import { useEffect, useState, useRef } from 'react'
import { checkoutSchema, type Checkout, type OrderItem, type Sale } from '../shared/contracts'
import { setQuantity, type Basket } from '../shared/basket'
import { catalog } from '../shared/catalog'
import { checkout, ApiError } from './api'
import { sum } from './format'

const key = 'aurvenik.pending.cash.v1'

function newId() {
  // Plain HTTP on a private network may only expose getRandomValues.
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
  return hex.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')
}

function initialOrder(service: Checkout['service']): Checkout {
  const stored = sessionStorage.getItem(key)
  if (stored) return checkoutSchema.parse(JSON.parse(stored))
  return { items: [], service, operationId: newId() }
}

function adjust(order: Checkout, productId: string, by: number): Checkout {
  const quantity = order.items.find(item => item.productId === productId)?.quantity ?? 0
  const target = Math.min(99, Math.max(0, quantity + by))
  const basket = setQuantity({ items: order.items, service: order.service }, productId, target)
  return { ...order, ...basket }
}

export function orderedLine(item: OrderItem) {
  const { name, price } = catalog.find(p => p.id === item.productId)!
  return { ...item, name, price }
}

type Payment = 'editing' | 'confirm' | 'sending' | 'retry' | 'rejected'

function useSubmit(order: Checkout, setPayment: (stage: Payment) => void, saved: (sale: Sale) => void) {
  const sending = useRef(false)
  return async function pay() {
    if (sending.current || !order.items.length) return
    sending.current = true
    setPayment('sending')
    try {
      // A lost acknowledgement must keep the original payload, even after a reload.
      sessionStorage.setItem(key, JSON.stringify(order))
      const paid = await checkout(order)
      sessionStorage.removeItem(key)
      saved(paid)
    } catch (err) {
      if (err instanceof ApiError && [400, 409].includes(err.status)) {
        sessionStorage.removeItem(key)
        setPayment('rejected')
      } else setPayment('retry')
    } finally {
      sending.current = false
    }
  }
}

function usePayment(order: Checkout, reset: () => void) {
  const [payment, setPayment] = useState<Payment>(order.items.length ? 'retry' : 'editing')
  const [receipt, setReceipt] = useState<Sale | null>(null)
  const pay = useSubmit(order, setPayment, paid => {
    setReceipt(paid)
    reset()
    setPayment('editing')
  })

  function cancel() {
    if (payment === 'rejected') reset()
    setPayment('editing')
    setReceipt(null)
  }

  return { payment, receipt, pay, confirm: () => setPayment('confirm'), cancel }
}

export function useOrder(defaultService: Checkout['service']) {
  const [order, setOrder] = useState(() => initialOrder(defaultService))
  const payment = usePayment(order, () => setOrder(initialOrder(defaultService)))
  useEffect(() => {
    setOrder(previous => previous.items.length || previous.service === defaultService
      ? previous : { ...previous, service: defaultService })
  }, [defaultService])
  const lines = order.items.map(orderedLine)
  const change = (productId: string, by: number) => setOrder(previous => adjust(previous, productId, by))
  const apply = (base: Checkout, target: Basket) => {
    if (payment.payment !== 'editing') return
    setOrder(previous => previous === base ? { ...previous, ...target } : previous)
  }
  const setService = (service: Checkout['service']) => setOrder({ ...order, service })

  return {
    ...order, ...payment, lines, amount: sum(lines), change, setService,
    count: lines.reduce((count, line) => count + line.quantity, 0),
    draft: order, apply, clear: () => apply(order, { items: [], service: order.service }),
  }
}

export type Order = ReturnType<typeof useOrder>
