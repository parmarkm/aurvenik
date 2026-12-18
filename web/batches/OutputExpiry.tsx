import { useState } from 'react'
import { expiryDate, outputReviewSchema, type BatchPlan } from '../../shared/batches'
import { displayDate } from './model'

type Input = { plan: BatchPlan; today: string; days?: number; expiry?: string }

function dayCount(today: string, expiry: string) {
  if (!expiry) return ''
  return String((Date.parse(expiry) - Date.parse(today)) / 86_400_000)
}

export function useOutputExpiry({ plan, today, days, expiry }: Input) {
  const [date, setDate] = useState(expiry ?? expiryDate(today, days ?? plan.days))
  const [count, setCount] = useState(dayCount(today, date))
  const result = outputReviewSchema.safeParse({ manufactured: today, expiry: date, revision: plan.production?.revision ?? 0 })
  function changeDays(text: string) {
    setCount(text)
    const valid = /^\d{1,3}$/.test(text) && Number(text) <= 365
    setDate(valid ? expiryDate(today, Number(text)) : '')
  }
  function changeDate(text: string) {
    setDate(text)
    setCount(dayCount(today, text))
  }
  return { today, count, changeDays, date, changeDate, review: result.success ? result.data : undefined }
}

type Fields = { state: ReturnType<typeof useOutputExpiry>; busy: boolean }

export function OutputExpiry({ state, busy }: Fields) {
  const { today, date, changeDate, count, changeDays, review } = state
  return <fieldset disabled={busy} className="output-expiry">
    <legend>Produced {displayDate(today)} · IST</legend>
    <div>
      <label>Shelf life (days)
        <input type="number" required min="0" max="365" value={count} onChange={event => changeDays(event.target.value)}/>
      </label>
      <label>Expiry date
        <input type="date" className="workspace-control" required min={today} max={expiryDate(today, 365)}
          value={date} onChange={event => changeDate(event.target.value)}/>
      </label>
    </div>
    {review ? <p>Sell through {displayDate(date)}. Use 0 days for same-day items.</p>
      : <p role="alert">Select today or up to 365 days later.</p>}
  </fieldset>
}
