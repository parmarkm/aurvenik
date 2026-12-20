import { useState } from 'react'
import { chefScore, chefWeights, type ChefRatings } from '../../shared/trials'
import { Check, Choice, entry, metricTitle } from './fields'

const criteria = Object.entries(chefWeights)

export function assessment(data: FormData) {
  const values = criteria.map(([key]) => [key, Number(entry(data, key))] as const).filter(([, n]) => n)
  return { ratings: Object.fromEntries(values), designPass: data.has('designPass') }
}

function useRatings() {
  const [ratings, set] = useState<ChefRatings>({})
  function rate(key: string, raw: string) {
    const next = { ...ratings }
    if (raw) next[key as keyof ChefRatings] = Number(raw)
    else delete next[key as keyof ChefRatings]
    set(next)
  }
  return { ratings, rate }
}

export function Assessment({ saved }: { saved?: ChefRatings }) {
  const { ratings, rate } = useRatings()
  const values = saved ?? ratings
  const { total, points } = chefScore(values)
  return <div className="workspace-stack">
    <h3>Chef score · {total == null ? 'Incomplete' : total + '/100'}</h3>
    <div className="trial-fields">{criteria.map(([key, weight]) => {
      const value = values[key as keyof ChefRatings]
      const title = metricTitle(key)
      return <div key={key}>
        {saved ? <strong>{title}</strong> : <Choice label={title} value={value ?? ''} name={key}
          onChange={e => rate(key, e.target.value)}>
          <option value="">Unanswered</option>
          {[1, 2, 3, 4, 5].map(n => <option key={n}>{n}</option>)}
        </Choice>}
        <p>{value ?? '—'} × {weight} ÷ 5 = {points[key] ?? '—'}</p>
      </div>
    })}</div>
    {!saved && <Check name="designPass" label="Design passes the stated checks"/>}
  </div>
}
