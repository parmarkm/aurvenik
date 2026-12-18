import { useRef, useState } from 'react'
import { ApiError } from '../../api'

type Posting<Input, Result> = {
  restore: () => Input | undefined
  post: (input: Input) => Promise<Result>
  saved: (result: Result) => void
  unconfirmed: string
}

export function usePosting<Input, Result>({ restore, post, saved, unconfirmed }: Posting<Input, Result>) {
  const [pending, setPending] = useState(restore)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const lock = useRef(false)
  async function submit(input: Input) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try {
      saved(await post(input))
    } catch (cause) {
      const uncertain = restore()
      setPending(uncertain)
      if (uncertain) warn(unconfirmed)
      else warn(cause instanceof ApiError ? cause.message : 'Allow browser storage before posting.')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return { busy, error, pending, submit, reset: () => warn('') }
}
