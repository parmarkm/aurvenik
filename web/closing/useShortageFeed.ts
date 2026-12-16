import { useEffect, useState } from 'react'
import type { ShortageReport } from '../../shared/shortages'
import { getShortages } from '../api'
import type { ShortageRequest } from './ShortagePanel'

type Feed = { reports: ShortageReport[]; request?: ShortageRequest }

// Keep unsaved counts, a review in progress and uncertain retries intact.
export function useShortageFeed({ reports, revision, request }: Feed & { revision: number }, paused: boolean) {
  const [feed, update] = useState<Feed>({ reports })
  const [error, warn] = useState('')
  useEffect(() => {
    if (paused) return
    let active = true
    getShortages().then(rows => {
      if (!active) return
      update({ reports: rows, request })
      warn('')
    }).catch(() => {
      if (active) warn('Could not refresh stock shortages. Refresh Night close to check the latest count.')
    })
    return () => { active = false }
  }, [revision, request, paused])
  return { reports: feed.reports, request: paused || request === feed.request ? request : undefined, error }
}
