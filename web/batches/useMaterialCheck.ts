import { useEffect, useState } from 'react'
import type { BatchPlan } from '../../shared/batches'
import { materialNeeds, type InventoryBalance, type InventoryView, type MaterialNeed } from '../../shared/inventory'
import { materialKey } from '../../shared/materials'
import { shortageReasonSchema } from '../../shared/productionSchedule'
import { getInventory } from '../api'

export function compareMaterials(needs: MaterialNeed[], balances: InventoryBalance[]) {
  return needs.map(need => {
    const key = materialKey(need.name)
    const match = balances.find(row => row.kind === need.kind && row.key === key)
    const available = match?.available ?? 0
    const blocked = !!(match?.pending || match?.expired) && need.quantity > available
    return { ...need, key, available, gap: Math.max(0, need.quantity - available), ...(blocked ? { blocked } : {}) }
  })
}

function useAvailability(tracked: boolean) {
  const [stock, set] = useState<Pick<InventoryView, 'balances' | 'revision'>>()
  const [failed, fail] = useState(false)
  const [version, bump] = useState(0)
  useEffect(() => {
    if (!tracked) return
    let active = true
    getInventory().then(({ balances, revision }) => { if (active) set({ balances, revision }) })
      .catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [tracked, version])
  function refresh() {
    set(undefined)
    fail(false)
    bump(value => value + 1)
  }
  return { ...stock, failed, refresh }
}

export function useMaterialCheck(plan: BatchPlan, units: number, initialReason = '') {
  const [reason, change] = useState(initialReason)
  const first = !plan.production && !plan.output
  const tracked = first && !!(plan.yieldUnits || plan.packaging?.length)
  const stock = useAvailability(tracked)
  const valid = Number.isInteger(units) && units > 0 && units <= 999
  const needs = tracked && valid ? materialNeeds(plan, units) : []
  const rows = stock.balances && compareMaterials(needs, stock.balances)
  const short = rows?.some(row => row.gap > 0)
  const blocked = rows?.some(row => row.blocked)
  const shortageReason = short && !blocked ? reason.trim() : undefined
  const ready = !tracked || (!!rows && !blocked && (!short || shortageReasonSchema.safeParse(shortageReason).success))
  function refresh() {
    change('')
    if (tracked) stock.refresh()
  }
  return {
    tracked, rows, failed: stock.failed, refresh, short, blocked, ready, reason, change,
    input: shortageReason ? { shortageReason, inventoryRevision: stock.revision } : {},
  }
}
