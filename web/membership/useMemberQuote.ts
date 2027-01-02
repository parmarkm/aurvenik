import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { MemberDiscountRequest, MemberDiscountResult } from '../../shared/memberDiscount'
import { ApiError, reviewMemberDiscount } from '../api'

type Quote = { result?: MemberDiscountResult; error?: string; previousQuote?: string }
type Request = Omit<MemberDiscountRequest, 'previousQuote'>
const expired = 'This discount review expired. Check the current amount again.'

async function readDiscount(input: MemberDiscountRequest): Promise<Quote> {
  const started = Date.now()
  try {
    const result = await reviewMemberDiscount(input)
    const seconds = result.seconds - (Date.now() - started) / 1000
    if (seconds <= 0) return { error: expired }
    return { result: { ...result, seconds } }
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message }
    return { error: 'Could not check the discount. Please try again.', previousQuote: input.previousQuote }
  }
}

// One private read per verified basket. A review can be dismissed without
// detaching a completed quote or accepting the reply of a cancelled request.
export function useMemberQuote(request?: Request) {
  const [quote, set] = useState<Quote>()
  const sequence = useRef(0)
  const read = useCallback(async (previousQuote?: string) => {
    const current = ++sequence.current
    if (!request) return set(undefined)
    set({ previousQuote })
    const next = await readDiscount({ ...request, previousQuote })
    if (sequence.current === current) set(next)
  }, [request])
  useLayoutEffect(() => {
    void read()
    return () => { sequence.current++ }
  }, [read])
  const result = quote?.result
  useLayoutEffect(() => {
    if (!result) return
    const timer = window.setTimeout(() => set({ error: expired }), result.seconds * 1000)
    return () => window.clearTimeout(timer)
  }, [result])
  function cancel() {
    if (!quote || quote.error || quote.result) return
    sequence.current++
    set({ error: 'Review cancelled. Check the discount before charging.', previousQuote: quote.previousQuote })
  }
  function invalidate() {
    sequence.current++
    set({ error: 'The discount changed. Review it again before charging.' })
  }
  const refresh = () => read(result?.quoteRef ?? quote?.previousQuote)
  return { quote, refresh, cancel, invalidate }
}
