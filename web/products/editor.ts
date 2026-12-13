import { useState } from 'react'
import { menuProductSchema, validateProduct, type MenuEdit } from '../../shared/products'
import { parsePrice } from '../../shared/rupees'
import { ApiError, saveItem } from '../api'
import { newId } from '../operation'
import type { MenuState } from './useMenu'

export type Item = MenuEdit['product']
export type EditorProps = {
  initial?: Item
  menu: MenuState
  close: () => void
  saved: (item: Item) => void
}

function fields(item?: Item) {
  if (!item) return { name: '', category: '', price: '', barcode: '', active: true }
  return { ...item, price: String(item.price / 100), barcode: item.barcode ?? '' }
}

function readDraft(form: ReturnType<typeof fields>, menu: MenuState): MenuEdit {
  const price = parsePrice(form.price)
  if (!price) throw new Error('Enter a price from ₹0.01 to ₹99,999.99 with up to two decimal places.')
  const parsed = menuProductSchema.safeParse({ ...form, price, barcode: form.barcode || undefined })
  if (!parsed.success) throw new Error(parsed.error.issues[0].message)
  validateProduct(parsed.data, menu.data.products)
  return { operationId: newId(), product: parsed.data, revision: menu.data.revision }
}

function useSave({ menu, saved }: EditorProps) {
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const [retry, remember] = useState<MenuEdit>()
  async function send(edit: MenuEdit) {
    setBusy(true)
    warn('')
    try {
      menu.update(await saveItem(edit))
      if (retry) await menu.refresh()
      saved(edit.product)
    } catch (err) {
      if (err instanceof ApiError && err.status < 500) {
        remember(undefined)
        warn(err.message)
      } else {
        remember(edit)
        warn('Could not confirm the change. Retry the same save or close and refresh the menu.')
      }
    } finally { setBusy(false) }
  }
  return { busy, error, warn, retry, send }
}

export function useEditor(props: EditorProps) {
  const [form, set] = useState(() => fields(props.initial))
  const { busy, error, warn, retry, send } = useSave(props)
  function change(update: Partial<typeof form>) {
    warn('')
    set({ ...form, ...update })
  }
  function submit() {
    if (busy) return
    try { void send(retry ?? readDraft(form, props.menu)) }
    catch (e) { warn(e instanceof Error ? e.message : 'Check the item details.') }
  }
  return { form, change, error, submit, busy, retry }
}
