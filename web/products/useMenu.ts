import { useCallback, useEffect, useState } from 'react'
import type { MenuData } from '../../shared/products'
import { getMenu } from '../api'

export type MenuState = {
  data: MenuData
  update: (next: MenuData) => void
  refresh: () => Promise<boolean>
  refreshStock: () => void
  loading: boolean
  failed: boolean
}

export function useMenu() {
  const [data, setData] = useState<MenuData>()
  const [loading, busy] = useState(false)
  const [failed, fail] = useState(false)
  const update = useCallback((next: MenuData) => {
    setData(old => old && old.revision > next.revision ? old : { ...next, stock: next.stock ?? old?.stock })
    fail(false)
  }, [])
  const refresh = useCallback(async () => {
    busy(true)
    try {
      update(await getMenu())
      return true
    } catch {
      fail(true)
      return false
    } finally { busy(false) }
  }, [update])
  const refreshStock = useCallback(() => {
    void getMenu().then(update).catch(() => undefined)
  }, [update])
  useEffect(() => { void refresh() }, [refresh])
  const stockEnabled = data?.stock !== undefined
  useEffect(() => {
    if (!stockEnabled) return
    const interval = window.setInterval(refreshStock, 5000)
    return () => window.clearInterval(interval)
  }, [stockEnabled, refreshStock])
  return { data, update, refresh, refreshStock, failed, loading }
}
