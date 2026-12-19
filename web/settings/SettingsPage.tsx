import { useState } from 'react'
import { MappingCard } from './company/MappingCard'
import { CompanyCard } from './company/CompanyCard'
import type { CompanyRequest } from './company/companyRequest'
import { SettingsRequest, useBrandReview, type BrandReview } from './SettingsRequest'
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

type Editor = Omit<Props, 'select'> & { preview: BrandReview }

function Panel({section, prefs, preview}: Editor) {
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
  if (section === 'branding') return <BrandingPanel prefs={prefs} preview={preview}/>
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

function SettingsForm({section, prefs, preview}: Editor) {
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
      <Panel section={section} prefs={prefs} preview={preview}/>
    </fieldset>
    <Actions prefs={prefs} section={section}/>
  </form>
}

function SettingsSections({ section, select }: Pick<Props, 'section' | 'select'>) {
  return <div className="settings-list" role="group" aria-label="Settings sections">
    {sections.map(([key, Icon, name]) =>
      <button key={key} aria-pressed={section === key} onClick={() => select(key)}>
        <Icon size={19}/>{name}<ChevronRight className="section-arrow" size={16}/>
      </button>)}
  </div>
}

function SettingsEditor({section, prefs, select}: Props) {
  const preview = useBrandReview()
  const [proposal, propose] = useState<CompanyRequest>()
  return <main className="settings-scroll">
    <div className="settings-page" data-section={section}>
      <header className="settings-heading">
        <h1>Settings</h1>
        <SettingsRequest section={section} prefs={prefs} preview={preview} propose={propose}/>
      </header>
      <div className="settings-layout">
        <SettingsSections section={section} select={select}/>
        <div className="settings-stack">
          <SettingsForm section={section} prefs={prefs} preview={preview}/>
          {section === 'general' && prefs.load === 'ready' && <>
            <CompanyCard proposal={proposal} dirty={prefs.dirty || prefs.busy} receiptName={prefs.current.general.businessName}/>
            <MappingCard proposal={proposal}/>
          </>}
        </div>
      </div>
    </div>
  </main>
}

export function SettingsPage(props: Props) {
  return <SettingsEditor key={props.section} {...props}/>
}
