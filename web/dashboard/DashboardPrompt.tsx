import { useState } from 'react'
import { intelligencePrompt } from '../../shared/intelligence/prompt'
import { dashboardPrompt, type DashboardQuery } from '../../shared/dashboard'
import { Prompt } from '../Prompt'

type Props = {
  apply: (query: DashboardQuery) => void
  kitchen: (text: string) => string | undefined
  review?: () => void
}

export function DashboardPrompt({ apply, review, kitchen }: Props) {
  const [text, change] = useState('')
  const [error, warn] = useState('')
  function submit(value: string) {
    const message = kitchen(value)
    if (message !== undefined) return warn(message)
    if (review && intelligencePrompt(value)) {
      warn('')
      review()
      return
    }
    const query = dashboardPrompt(value)
    warn(query ? '' : 'Filters unchanged. Try “Show production” or “Show dashboard for bread”.')
    if (query) apply(query)
  }
  return <div className="order-ai">
    <Prompt task="dashboard" label="Dashboard instructions" placeholder="Show stock in transit"
      busy={false} value={text} change={value => { change(value); warn('') }} submit={submit} action="Show results"/>
    {error ? <p role="alert">{error}</p>
      : <p>Try “Show expiry alerts” or “Show requests for bread”. Prompts filter batches locally.</p>}
  </div>
}
