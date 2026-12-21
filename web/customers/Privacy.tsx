import { useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { privacyNotice } from '../../shared/customers'

function Notice() {
  return <section className="customer-notice">
    <h3><ShieldCheck size={21}/>Your privacy choices</h3>
    <p>You can buy without a profile. With permission we use your phone for lookup and save your name and phone.</p>
    <p>Optional details include email for contact, day and month for occasions, and business details for billing.</p>
    <p>Choose each purchase link, order updates and offers separately. If you request a code, our provider gets your number and code.</p>
    <p>Ask the Owner at the counter to see or correct data, withdraw permission, request erasure, nominate someone or complain. We keep legally required records.</p>
  </section>
}

export function Privacy({ admit }: { admit: () => void }) {
  const [confirmed, set] = useState(false)
  return <>
    <Notice/>
    <div>
      <p>Explain in their language. If under 18 or unsure, use walk-in.</p>
      <label className="customer-option"><input data-start type="checkbox" checked={confirmed}
        onChange={e => set(e.target.checked)}/>I shared this notice with an adult acting for themselves</label>
    </div>
    <button className="primary" disabled={!confirmed} onClick={admit}>
      Continue to customer <ArrowRight size={18}/>
    </button>
  </>
}

export function ReadNotice() {
  return <details>
    <summary className="workspace-disclosure">Privacy notice · {privacyNotice.notice}</summary>
    <Notice/>
  </details>
}
