import { useEffect, useState } from 'react'
import { activityPrompt, type ActivityPage, type ActivityQuery } from '../../shared/activity'
import { getActivity } from '../api'
import { usePromptRoute } from '../PromptRoute'

function usePage(query: ActivityQuery) {
  const [page, show] = useState<ActivityPage>()
  const [busy, wait] = useState(true)
  const [error, warn] = useState('')
  useEffect(() => {
    let active = true
    wait(true)
    warn('')
    if (!query.before) show(undefined)
    getActivity(query).then(result => {
      if (active) show(prior => query.before && prior
        ? { events: [...prior.events, ...result.events], more: result.more } : result)
    }).catch(() => {
      if (active) warn('Could not load the activity log. Check your connection and try again.')
    }).finally(() => { if (active) wait(false) })
    return () => { active = false }
  }, [query])
  return { page, busy, error }
}

export function useActivity() {
  const [text, setText] = useState('')
  const [query, request] = useState<ActivityQuery>({ search: '' })
  const { page, busy, error } = usePage(query)
  function search(value: string) {
    const target = activityPrompt(value)?.search ?? value.trim()
    setText(target)
    request({ search: target })
  }
  usePromptRoute({ task: 'activity', submit: search })

  function older() {
    const before = page?.events.at(-1)?.number
    if (!busy && before && page?.more) request({ search: query.search, before })
  }
  return { text, setText, query, page, busy, error, search, older, retry: () => request({ ...query }) }
}
