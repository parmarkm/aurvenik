import { useEffect, useRef, useState } from 'react'
import { ScanBarcode, X } from 'lucide-react'
import { BasketError } from '../shared/basket'
import { planNumber } from '../shared/planCode'
import { findScanned } from '../shared/scan'
import type { Order } from './order'

function useSearchShortcut() {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.key !== '/' || document.querySelector('[role="dialog"]')) return
      event.preventDefault()
      input.current?.focus()
      input.current?.select()
    }
    document.addEventListener('keydown', focus)
    return () => document.removeEventListener('keydown', focus)
  }, [])
  return input
}

function scanItem(order: Order, barcode: string) {
  const batch = planNumber(barcode.trim())
  const tracked = batch && Object.entries(order.menu.data.stock ?? {})
    .find(([, stock]) => stock.batches.some(row => row.number === batch))
  const item = batch ? order.menu.data.products.find(product => tracked && product.id === tracked[0] && product.active)
    : findScanned(order.menu.data.products, barcode)
  if (!item) throw new BasketError('No produced batch matches this barcode.')
  const count = order.items.find(line => line.productId === item.id)?.quantity ?? 0
  if (count >= 99) throw new BasketError('This item is already at the limit of 99.')
  if (!count && order.items.length >= 100) throw new BasketError('Limit of 100 items reached.')
  order.change(item.id, 1, batch)
  if (order.menu.data.stock?.[item.id]) return 'Checking outlet stock for ' + item.name
  return 'Added ' + item.name + ' · ' + (count + 1) + ' in order'
}

type Props = { order: Order; value: string; change: (s: string) => void }
type Notice = { error: boolean; text: string }

function useScan({ order, value, change }: Props) {
  const input = useSearchShortcut()
  const [notice, set] = useState<Notice>()
  function edit(text: string) {
    set(undefined)
    change(text)
  }
  function scan() {
    if (!value || order.payment !== 'editing' || order.stockBusy || order.heldStock) return
    try {
      set({ error: false, text: scanItem(order, value) })
      change('')
    } catch (error) {
      input.current?.select()
      set({ error: true, text: error instanceof BasketError ? error.message : 'Check the barcode and try again.' })
    }
  }
  useEffect(() => {
    if (!notice || notice.error) return
    const timer = window.setTimeout(() => set(undefined), 2600)
    return () => window.clearTimeout(timer)
  }, [notice])
  return { input, notice, edit, scan }
}

export function SearchBox(props: Props) {
  const { input, notice, edit, scan } = useScan(props)
  return <div className="scan-box">
    <div className="search-box">
      <ScanBarcode size={20}/>
      <input aria-label="Search menu" ref={input} placeholder="Search or scan barcode" value={props.value}
        onKeyDown={e => {
          if (e.key === 'Escape') edit('')
          if (e.key === 'Enter' && !e.repeat && !e.nativeEvent.isComposing) {
            e.preventDefault()
            scan()
          }
        }} onChange={e => edit(e.target.value)}/>
      {props.value ? <button onClick={() => { edit(''); input.current?.focus() }} aria-label="Clear search">
        <X size={17}/>
      </button> : <kbd>/</kbd>}
    </div>
    {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
  </div>
}
