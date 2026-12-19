import { createContext, useContext, useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { findMaterial, type MaterialItem } from '../../shared/materialCatalog'
import type { InventoryBalance } from '../../shared/inventory'
import { getInventory, getMaterialCatalog } from '../api'
import { availableText } from './materials'

type Stock = {
  items: MaterialItem[]
  balances?: InventoryBalance[]
  loading: boolean
  checking?: boolean
  failed?: boolean
  openMaterial?: (code: string) => void
}

const initial: Stock = { items: [], loading: true, checking: true }
export const RecipeStock = createContext<Stock>(initial)
export const useRecipeStock = () => useContext(RecipeStock)

export function useStockLookup(openMaterial: Stock['openMaterial']) {
  const [stock, set] = useState(initial)
  const [request, load] = useState(0)
  useEffect(() => {
    let active = true
    getMaterialCatalog()
      .then(items => { if (active) set(prev => ({ ...prev, items, loading: false })) })
      .catch(() => { if (active) set(prev => ({ ...prev, failed: true, loading: false })) })
    getInventory()
      .then(({ balances }) => { if (active) set(prev => ({ ...prev, balances, checking: false })) })
      .catch(() => { if (active) set(prev => ({ ...prev, balances: undefined, checking: false })) })
    return () => { active = false }
  }, [request])
  function refresh() {
    set(initial)
    load(value => value + 1)
  }
  return { stock: { ...stock, openMaterial }, refresh }
}

type Props = { name: string; kind: MaterialItem['kind']; link?: boolean }

export function StockReference({ name, kind, link }: Props) {
  const { items, balances, loading, checking, failed, openMaterial } = useRecipeStock()
  if (loading || checking) return <small className="recipe-stock">Checking stock…</small>
  const item = findMaterial(items, kind, name)
  if (!item) return <small className="recipe-stock">
    {failed ? 'Material list unavailable' : 'Unlisted · linked by name when saved'}
  </small>
  const label = item.code + ' · ' + availableText(balances, kind, item.name)
  if (!link || !openMaterial) return <small className="recipe-stock">{label}</small>
  return <button type="button" className="recipe-stock" aria-label={'View stock for ' + item.name + ' ' + item.code}
    onClick={() => openMaterial(item.code)}>
    {label}<ArrowUpRight size={14} aria-hidden/>
  </button>
}
