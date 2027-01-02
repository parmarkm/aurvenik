import { useEffect, useState } from 'react'
import type { MemberSetup } from '../../shared/membership'
import { readMemberSetup } from '../api'
import { usePermission } from '../StaffGate'
import { LookupForm } from './LookupForm'
import type { MemberCheck } from './useMemberCheck'

type Props = { check: MemberCheck; settings?: () => void }

function Missing({ check, settings, company }: Props & { company: boolean }) {
  const owner = usePermission('admin')
  return <>
    <h3>{company ? 'Company setup required' : 'Outlet assignment required'}</h3>
    {owner && settings ? <>
      <p>{company ? 'Register the legal company for this counter, then assign its outlet.'
        : 'Choose which operating site serves this counter. Registering a site alone leaves the outlet unassigned.'}</p>
      <button className="primary" onClick={() => { check.close(); settings() }}>Open POS settings</button>
    </> : <p>Ask the Owner to finish setup in Settings → POS.</p>}
  </>
}

function useSetup() {
  const [setup, show] = useState<MemberSetup | 'failed'>()
  const [attempt, start] = useState(0)
  useEffect(() => {
    let active = true
    readMemberSetup().then(result => { if (active) show(result) }, () => { if (active) show('failed') })
    return () => { active = false }
  }, [attempt])
  return { setup, retry: () => { show(undefined); start(value => value + 1) } }
}

function Reader({ mode }: { mode: MemberSetup['reader'] }) {
  if (mode === 'nuark') return <p className="member-practice">Nu’Ark · Read-only</p>
  if (mode === 'practice') return <p className="member-practice">Practice · Sample cards only</p>
  return <p role="alert">Member checks are unavailable on this counter.</p>
}

export function Setup(props: Props) {
  const { setup, retry } = useSetup()
  if (!setup) return <p role="status">Checking counter setup…</p>
  if (setup === 'failed') return <>
    <p role="alert">Could not read this counter’s setup. Check the local connection.</p>
    <button className="secondary" onClick={retry}>Retry</button>
  </>
  return <>
    <Reader mode={setup.reader}/>
    {setup.missing ? <Missing {...props} company={setup.missing === 'company'}/> :
      setup.reader !== 'unavailable' && <LookupForm key={props.check.view.error} check={props.check}/>}
  </>
}
