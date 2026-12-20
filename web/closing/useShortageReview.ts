import { useEffect, useRef, useState } from 'react'
import type { ClosingRequest } from '../../shared/closingPrompt'
import type { ShortageLocation, ShortageReport } from '../../shared/shortages'
import type { ReviewControls } from './ShortageReview'
import { useShortageFeed } from './useShortageFeed'

export type Choice = Extract<ClosingRequest, { action: 'shortage' }>
export type ShortageRequest = Choice | { action: 'shortages'; number?: number }
export type Props = ReviewControls & {
  revision: number
  reports: ShortageReport[]
  admin: boolean
  locations?: readonly ShortageLocation[]
  request?: ShortageRequest
}

function missing(number: number) {
  return 'Shortage #' + number + ' is unavailable. Check the number or refresh stock shortages.'
}

function unavailable(reports: ShortageReport[], choice: Choice, draft?: Choice) {
  const report = reports.find(row => row.number === choice.number)
  if (!report) return missing(choice.number)
  if (report.status !== 'pending') return 'Shortage #' + report.number + ' was already marked ' + report.status + '.'
  if (choice.foundQuantity && choice.foundQuantity > report.quantity) return 'Units found exceed the quantity on hold.'
  if (draft && (draft.number !== choice.number || draft.decision !== choice.decision || choice.reason || choice.foundQuantity)) {
    return 'Finish or cancel the review of shortage #' + draft.number + ' before starting another.'
  }
  if (choice.decision === 'missing' && report.conflict) return 'Check the stock conflict on shortage #' + report.number + ' first.'
}

function usePromptReview(request: ShortageRequest | undefined, open: (choice: Choice) => boolean, show: (n?: number) => void) {
  const panel = useRef<HTMLElement>(null)
  const delivered = useRef<ShortageRequest>(undefined)
  useEffect(() => {
    if (!request || request === delivered.current) return
    delivered.current = request
    if (request.action === 'shortages') show(request.number)
    else if (open(request)) {
      panel.current?.querySelector<HTMLElement>('input, textarea')?.focus()
      return
    }
    panel.current?.focus()
  })
  return panel
}

function useSelection(available: ShortageReport[], draft?: Choice) {
  const [target, setTarget] = useState<number>()
  const [message, warn] = useState('')
  const reports = target ? available.filter(row => row.number === target) : available
  function show(number?: number) {
    if (draft && number !== draft.number) return warn('Finish or cancel the current review before selecting another report.')
    setTarget(number)
    warn('')
  }
  const error = message || (target && !reports.length ? missing(target) : '')
  return { reports, target, show, error, warn }
}

export function useReview(input: Props) {
  const [selected, select] = useState<Choice>()
  const feed = useShortageFeed(input, !!selected || input.busy)
  const { locations } = input
  const available = locations ? feed.reports.filter(row => locations.includes(row.location)) : feed.reports
  const canReview = input.admin || !!locations?.length
  const draft = available.some(row => row.number === selected?.number && row.status === 'pending') ? selected : undefined
  const { reports, target, show, error, warn } = useSelection(available, draft)
  function open(choice: Choice) {
    const issue = canReview ? unavailable(available, choice, draft) : 'This account cannot decide stock shortages.'
    if (issue) warn(issue)
    else {
      if (target) show(choice.number)
      else warn('')
      select(choice)
    }
    return !issue
  }
  const panel = usePromptReview(feed.request, open, show)
  const cancel = () => { select(undefined); warn('') }
  return { panel, draft, ...feed, reports, canReview, target, message: feed.error || error, open, show, cancel }
}
