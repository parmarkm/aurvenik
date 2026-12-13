import { useCallback, useEffect, useState } from 'react'
import type { MenuData } from '../../shared/products'
import { getMenu } from '../api'

export type MenuState = {
  data: MenuData
  update: (next: MenuData) => void
  refresh: () => Promise<boolean>
  loading: boolean
  failed: boolean
}

export function useMenu() {
  const [data, setData] = useState<MenuData>()
  const [loading, busy] = useState(false)
  const [failed, fail] = useState(false)
  const update = useCallback((next: MenuData) => {
    setData(old => old && old.revision > next.revision ? old : next)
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
  useEffect(() => { void refresh() }, [refresh])
  return { data, update, refresh, failed, loading }
}
