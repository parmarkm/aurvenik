import { useEffect, useState } from 'react'
import type { RecoverableCart } from '../../shared/carts'
import { referencedCart, type CartPrompt } from '../../shared/cartPrompt'
import { ApiError, getCarts } from '../api'

export type CartChoice = { cart: RecoverableCart; action: 'recover' | 'release' }

function requestedChoice(carts: RecoverableCart[], admin: boolean, request?: CartPrompt): CartChoice | undefined {
  if (!request || request.action === 'list') return
  if (request.action === 'release' && !admin) throw new Error('Only a signed-in admin can release an abandoned cart.')
  const cart = referencedCart(carts, request.code)
  if (!cart) throw new Error('The code must match one open cart. Check the list and choose manually.')
  return { cart, action: request.action }
}

export function useCartList(admin: boolean, request?: CartPrompt) {
  const [carts, setCarts] = useState<RecoverableCart[]>()
  const [error, warn] = useState('')
  const [choice, select] = useState<CartChoice>()
  const [refresh, reload] = useState(0)
  useEffect(() => {
    let active = true
    setCarts(undefined)
    select(undefined)
    warn('')
    getCarts().then(entries => {
      if (!active) return
      setCarts(entries)
      if (refresh) return
      try { select(requestedChoice(entries, admin, request)) }
      catch (e) { warn((e as Error).message) }
    }, e => {
      if (active) warn(e instanceof ApiError ? e.message : 'Could not load open carts. Refresh to try again.')
    })
    return () => { active = false }
  }, [admin, request, refresh])
  const choose = (value: CartChoice) => { warn(''); select(value) }
  return { carts, error, choice, choose, reload: () => reload(n => n + 1) }
}
