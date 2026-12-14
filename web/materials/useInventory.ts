import { useEffect, useRef, useState } from 'react'
import type { InventoryInput, InventoryView } from '../../shared/inventory'
import { ApiError, getInventory } from '../api'
import { commitInventory, pendingInventory } from './inventoryRecovery'

const messages = {
  approve: 'Report approved.', reject: 'Report rejected.',
  count: 'Count sent for review.', dispose: 'Disposal sent for review.',
}

export function useInventory() {
  const [view, set] = useState<InventoryView>()
  const [failed, fail] = useState(false)
  const [revision, bump] = useState(0)
  function refresh() {
    fail(false)
    set(undefined)
    bump(value => value + 1)
  }
  useEffect(() => {
    let active = true
    getInventory().then(data => { if (active) set(data) })
      .catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [revision])
  return { view, failed, refresh, set }
}

function inventoryFailure(cause: unknown) {
  if (cause instanceof ApiError) return cause.message
  return pendingInventory() ? '' : 'Check browser storage before saving inventory changes.'
}

export function useInventoryChange(saved: (result: InventoryView) => void) {
  const [pending, retry] = useState(pendingInventory)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [message, notify] = useState('')
  const lock = useRef(false)
  async function save(input: InventoryInput) {
    if (lock.current) return
    lock.current = true
    wait(true)
    notify('')
    warn('')
    try {
      saved(await commitInventory(input))
      notify(messages[input.action])
    } catch (cause) {
      warn(inventoryFailure(cause))
    } finally {
      retry(pendingInventory())
      wait(false)
      lock.current = false
    }
  }
  return { busy, pending, message, error, save }
}
