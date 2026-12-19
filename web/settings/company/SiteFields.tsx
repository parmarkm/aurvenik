import { states, activityNames, type Activity } from '../../../shared/siteOptions'
import type { SiteDraft } from '../../../shared/sitePrompt'

type Props = { draft: SiteDraft; change: (draft: SiteDraft) => void }
const stateList = Object.entries(states).sort(([,a], [,b]) => a.localeCompare(b))

function Activities({ draft, change }: Props) {
  function toggle(key: Activity, checked: boolean) {
    const activities = checked ? [...draft.activities, key] : draft.activities.filter(item => item !== key)
    change({ ...draft, activities })
  }
  return <fieldset className="site-activities">
    <legend>Activities</legend>
    {(Object.keys(activityNames) as Activity[]).map(key =>
      <label key={key}>
        <input type="checkbox" checked={draft.activities.includes(key)}
          onChange={e => toggle(key, e.target.checked)}/>
        {activityNames[key]}
      </label>)}
  </fieldset>
}

export function SiteFields({ draft, change }: Props) {
  return <>
    <div className="site-fields">
      <label>Site code
        <input required maxLength={12} placeholder="BAK" value={draft.code}
          onChange={e => change({ ...draft, code: e.target.value })}/>
      </label>
      <label>Location
        <input required maxLength={160} placeholder="Basement" value={draft.location}
          onChange={e => change({ ...draft, location: e.target.value })}/>
      </label>
    </div>
    <label>State or union territory
      <select required value={draft.stateCode} onChange={e => change({ ...draft, stateCode: e.target.value })}>
        <option value="">Choose a state or territory</option>
        {stateList.map(([key, name]) => <option value={key} key={key}>{name}</option>)}
      </select>
    </label>
    <Activities draft={draft} change={change}/>
  </>
}

export function SiteDetails({ site }: { site: SiteDraft }) {
  return <div>
    <strong>{site.code} · {site.location}</strong>
    <p>{states[site.stateCode]} · {site.activities.map(key => activityNames[key]).join(', ')}</p>
  </div>
}
