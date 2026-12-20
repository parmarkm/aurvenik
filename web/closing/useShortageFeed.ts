import { useEffect, useState } from 'react'
import type { ShortageReport } from '../../shared/shortages'
import { getShortages } from '../api'
import type { ShortageRequest } from './useShortageReview'

type Feed = { reports: ShortageReport[]; request?: ShortageRequest }

// Keep unsaved counts, a review in progress and uncertain retries intact.
export function useShortageFeed({ reports, revision, request }: Feed & { revision: number }, paused: boolean) {
  const [feed, update] = useState<Feed>({ reports })
  const [loaded, ready] = useState(false)
  const [error, warn] = useState('')
  useEffect(() => {
    if (paused) return
    let active = true
    getShortages().then(rows => {
      if (!active) return
      update({ reports: rows, request })
      ready(true)
      warn('')
    }).catch(() => {
      if (!active) return
      update({ reports: [] })
      warn('Could not refresh stock shortages. Check your access and connection, then refresh.')
    })
    return () => { active = false }
  }, [revision, request, paused])
  return { loaded, reports: feed.reports, request: paused || request === feed.request ? request : undefined, error }
}
