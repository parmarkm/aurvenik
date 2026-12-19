import { useCallback, useEffect, useRef, useState } from 'react'
import type { AdviceBook, Scenario } from '../../../shared/advice/types'
import { getAdvice } from '../../api/advice'
import { selectedProduct } from './projection'

type View = { book?: AdviceBook; selected?: string; scenario?: Scenario; loading: boolean; failed?: boolean }

// Only an exact, unique name from the first read may acquire a prompt target.
// Later refreshes refer to the selected product by ID and preserve explicit overrides.
export async function readSnapshot(product?: string, target?: number, id?: string, scenario?: Scenario) {
  const book = await getAdvice(scenario)
  const selected = selectedProduct(book, id, product) ?? id
  if (id || !selected || !product || target === undefined) return { book, selected, scenario }
  const override = { productId: selected, target }
  const adjusted = await getAdvice(override)
  if (selectedProduct(adjusted, undefined, product) !== selected) throw new Error('Product changed')
  return { book: adjusted, selected, scenario: override }
}

function useSnapshot(product?: string, target?: number, initialId?: string) {
  const [view, set] = useState<View>({ loading: true })
  const request = useRef(0)
  const load = useCallback(async (id?: string, scenario?: Scenario) => {
    const token = ++request.current
    set(prev => ({ ...prev, loading: true, failed: false }))
    try {
      const result = await readSnapshot(product, target, id, scenario)
      if (token === request.current) set({ ...result, loading: false })
    } catch {
      if (token === request.current) set(prev => ({ ...prev, loading: false, failed: true }))
    }
  }, [product, target])
  useEffect(() => {
    void load(initialId)
    return () => { request.current++ }
  }, [load, initialId])
  return { view, set, load }
}

function useMinuteRefresh(refresh: () => void, loading: boolean) {
  useEffect(() => {
    if (loading) return
    const update = () => { if (!document.hidden) refresh() }
    const timer = window.setInterval(update, 60_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [refresh, loading])
}

export function useAdvice(product?: string, target?: number, initialId?: string) {
  const { view, set, load } = useSnapshot(product, target, initialId)
  const { book, selected, scenario, loading } = view
  const refresh = useCallback(() => void load(selected, scenario), [load, selected, scenario])
  useMinuteRefresh(refresh, loading)
  function choose(id: string) {
    if (id === selected) return
    if (scenario || loading || view.failed) void load(id)
    else set({ ...view, selected: id })
  }
  function calculate(target?: number) {
    if (selected) void load(selected, target === undefined ? undefined : { productId: selected, target })
  }
  const row = book?.rows.find(item => item.productId === selected)
  return { ...view, row, refresh, choose, calculate }
}
