import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { closingPrompt, shortageReportPrompt, type ClosePreference, type ClosingRequest } from '../../shared/closingPrompt'
import { Prompt } from '../Prompt'
import { useComposer } from '../PromptRoute'
import type { CloseView } from './useCloseView'

function changeSettings({ data, prefs, query }: CloseView, command: ClosePreference) {
  if (!prefs.admin) return 'Only the owner can change close settings.'
  if (query.day || !data || !prefs.settings) return 'Choose a trading period to change settings.'
  prefs.expand(true)
  if (command.action === 'settings') return
  if (command.action === 'cutoff') prefs.set({ ...prefs.settings, cutoff: command.cutoff })
  if (command.action === 'signer') {
    if (data.accounts.length < 2 || (command.username && !data.accounts.includes(command.username))) {
      return 'Choose an active Owner, Café or Barista account from the second signer list.'
    }
    prefs.set({ ...prefs.settings, secondSigner: command.username })
  }
  return 'Review the change below before choosing Save close settings.'
}

function edit(view: CloseView, command: ClosingRequest) {
  const { data, draft } = view
  if (!data) return 'Refresh the close to load the trading day.'
  if (command.action === 'sign') {
    if (data.recount) return 'Sales changed. Counter staff must submit a fresh count before signing.'
    if (!data.record) return 'Counter staff must submit the counts before signing. Refresh if already submitted.'
    return data.record.signature ? 'This close is already signed.' : 'Review the saved counts. Only the designated signer can sign below.'
  }
  if (data.record && !data.recount) return 'This close has already been submitted. Review the saved counts below.'
  if (command.action === 'cash') draft.setCash(command.amount)
  if (command.action === 'count') {
    if (!data.preview.stock.some(row => row.batch === command.batch)) return 'Choose a batch listed for this trading day.'
    draft.count(command.batch, command.location, command.quantity)
  }
  return 'Review the counted cash and physical quantities below. Submission requires your confirmation.'
}

function apply(view: CloseView, text: string) {
  if (view.busy) return 'Wait for the current change to finish.'
  const report = shortageReportPrompt(text)
  if (report && view.prefs.admin) return view.reviewShortage({ action: 'shortages', number: report.number })
  const command = closingPrompt(text)
  if (!command) return 'No changes made. Try “Set outlet count for batch 1 to 3”.'
  switch (command.action) {
    case 'current': case 'previous': return view.period(command.action)
    case 'saved': return view.history(command.day)
    case 'shortages': return view.reviewShortage({ action: 'shortages' })
    case 'shortage': return view.reviewShortage(command)
    case 'refresh': return view.reload()
    case 'settings': case 'cutoff': case 'signer': return changeSettings(view, command)
    default: return edit(view, command)
  }
}

function Composer(view: CloseView) {
  const [text, change] = useState('')
  const [message, notify] = useState('')
  return <div className="order-ai">
    <Prompt task="closing" label="Close instructions" placeholder="Set counted cash to ₹300"
      value={text} busy={view.busy} change={value => { change(value); notify('') }}
      submit={value => notify(apply(view, value) || '')} action="Review request"/>
    <p aria-live="polite">{message || 'Try “Show previous night close” or “Set bakery count for batch 1 to 3”.'}</p>
  </div>
}

export function ClosePrompt(view: CloseView) {
  const [visible, show] = useComposer('closing')
  return <>
    <header className="close-heading">
      <h1>Night close</h1>
      <button className="order-toggle" aria-expanded={visible} onClick={() => show(!visible)}>
        <Sparkles size={17}/>Close prompt
      </button>
    </header>
    {visible && (view.data || view.error) && <Composer {...view}/>}
  </>
}
