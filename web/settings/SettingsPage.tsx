import { WorkflowChecks } from './WorkflowChecks'
import { BrandingPanel } from '../branding/BrandingPanel'
import { CheckCircle2, ChevronRight, Palette, ReceiptText, Sparkles, Store } from 'lucide-react'
import { readable } from '../../shared/branding'
import type { Section } from '../../shared/settings'
import type { Preferences } from './useSettings'
import { General } from './General'
import { AI } from './AI'
import { Receipts } from './Receipts'
import './settings.css'

const sections = [
  ['general', Store, 'General'],
  ['ai', Sparkles, 'AI'],
  ['receipt', ReceiptText, 'Receipts'],
  ['branding', Palette, 'Branding'],
] as const

type Props = { section: Section; prefs: Preferences; select: (section: Section) => void }

function Panel({section, prefs}: Omit<Props, 'select'>) {
  const { values, change } = prefs
  if (section === 'general') {
    return <General value={values.general} change={value => change('general', value)}/>
  }
  if (section === 'ai') {
    return <>
      <AI key={prefs.revision} value={values.ai} change={prefs.changeAI}/>
      {prefs.current.ai.enabled && !prefs.dirty && <WorkflowChecks/>}
    </>
  }
  if (section === 'branding') return <BrandingPanel prefs={prefs}/>
  return <Receipts values={values} change={value => change('receipt', value)}/>
}

function Actions({prefs, section}: Omit<Props, 'select'>) {
  const { dirty, message, discard, busy, readingLogo, values } = prefs
  const valid = section === 'ai' ? !!values.ai.model :
    section !== 'branding' || readable(values.branding.ink, values.branding.paper)
  return <footer className="settings-actions">
    {message && <span role={message.error ? 'alert' : 'status'}>
      {!message.error && <CheckCircle2 size={16}/>}{message.text}
    </span>}
    {dirty && <button type="button" className="secondary" disabled={busy} onClick={discard}>Discard</button>}
    <button type="submit" className="primary" disabled={!dirty || busy || !valid}>
      {readingLogo ? 'Reading image…' : busy ? 'Saving…' : 'Save changes'}
    </button>
  </footer>
}

function SettingsForm({section, prefs}: Omit<Props, 'select'>) {
  if (prefs.load === 'loading') return <p role="status">Loading settings…</p>
  if (prefs.load === 'error') return <div className="settings-card settings-body">
    <p role="alert">Unable to load settings. Check the counter connection.</p>
    <button className="secondary" onClick={prefs.reload}>Retry</button>
  </div>
  return <form className="settings-card" onSubmit={event => {
    event.preventDefault()
    if (prefs.dirty && !prefs.busy) void prefs.save(section)
  }}>
    <fieldset className="settings-body" disabled={prefs.busy}>
      <Panel section={section} prefs={prefs}/>
    </fieldset>
    <Actions prefs={prefs} section={section}/>
  </form>
}

export function SettingsPage({section, prefs, select}: Props) {
  return <main className="settings-scroll" key={section}>
    <div className="settings-page" data-section={section}>
      <h1>Settings</h1>
      <div className="settings-layout">
        <div className="settings-list" role="group" aria-label="Settings sections">
          {sections.map(([key, Icon, name]) =>
            <button key={key} aria-pressed={section === key} onClick={() => select(key)}>
              <Icon size={19}/>{name}<ChevronRight className="section-arrow" size={16}/>
            </button>)}
        </div>
        <SettingsForm section={section} prefs={prefs}/>
      </div>
    </div>
  </main>
}
