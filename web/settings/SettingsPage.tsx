import { PolicyPanel } from './preorders/Panel'
import { CalendarCheck, Monitor } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { MappingCard } from './company/MappingCard'
import { CompanyCard } from './company/CompanyCard'
import type { CompanyRequest } from './company/companyRequest'
import { SettingsRequest, useBrandReview, type BrandReview } from './SettingsRequest'
import { BrandingPanel } from '../branding/BrandingPanel'
import { Banknote, Building2, CheckCircle2, ChevronRight, Palette, ReceiptText, ShieldCheck, Sparkles, Store } from 'lucide-react'
import { PrivateView, usePermission } from '../StaffGate'
import { readable } from '../../shared/branding'
import type { Section } from '../../shared/settings'
import type { Preferences } from './useSettings'
import { General } from './General'
import { AI } from './AI'
import { PaymentsPanel } from './payments/PaymentsPanel'
import { Receipts } from './Receipts'
import './settings.css'

const PosSetup = lazy(() => import('./PosSetup'))
const Profile = lazy(() => import('./profile/Profile'))
const OtpPanel = lazy(() => import('./otp/OtpPanel'))

const sections = [
  ['general', Store, 'General'],
  ['pos', Monitor, 'POS'],
  ['profile', Building2, 'Company profile'],
  ['ai', Sparkles, 'AI'],
  ['otp', ShieldCheck, 'OTP'],
  ['preorders', CalendarCheck, 'Pre-orders'],
  ['payments', Banknote, 'Payments'],
  ['receipt', ReceiptText, 'Receipts'],
  ['branding', Palette, 'Branding'],
] as const

type Props = { section: Section; prefs: Preferences; select: (section: Section) => boolean | undefined }

type Editor = Omit<Props, 'select'> & { preview: BrandReview }

function Panel({section, prefs, preview}: Editor) {
  const { values, change } = prefs
  if (section === 'general') {
    return <General value={values.general} change={value => change('general', value)}/>
  }
  if (section === 'ai') return <AI key={prefs.revision} value={values.ai} change={prefs.changeAI}
    checks={prefs.current.ai.enabled && !prefs.dirty}/>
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

function enterGeneral({ section, select, prefs }: Props) {
  if (section !== 'general') return select('general')
  if ((prefs.dirty || prefs.privateDirty) && !window.confirm('Discard unsaved changes?')) return false
  prefs.discard()
  return true
}

function SettingsSections(props: Props) {
  const { section, select, prefs } = props
  const active = prefs.pos?.active ? 'pos' : prefs.preorders?.panel ? 'preorders' :
    prefs.payments?.panel ? 'payments' : prefs.otp?.panel ? 'otp' : prefs.profile ? 'profile' : section
  function navigate(key: typeof sections[number][0]) {
    if (active === key || prefs.busy) return
    if (key === 'branding' || key === 'ai' || key === 'receipt') return select(key)
    if (!enterGeneral(props)) return
    if (key === 'pos') prefs.pos?.show(true)
    if (key === 'preorders') prefs.preorders?.open({ action: 'open' })
    if (key === 'payments') prefs.payments?.open({ action: 'open' })
    if (key === 'otp') prefs.otp?.open({ action: 'open' })
    if (key === 'profile') prefs.openProfile({ section: 'details', action: 'show' })
  }
  return <div className="settings-list" role="group" aria-label="Settings sections">
    {sections.filter(([key]) => (key !== 'pos' || prefs.pos) && (key !== 'payments' || prefs.payments) && (key !== 'preorders' || prefs.preorders)).map(([key, Icon, name]) =>
      <button key={key} aria-pressed={active === key} onClick={() => navigate(key)}>
        <Icon size={19}/>{name}<ChevronRight className="section-arrow" size={16}/>
      </button>)}
  </div>
}

function SettingsContent({section, prefs, preview, proposal}: Editor & { proposal?: CompanyRequest }) {
  if (prefs.preorders?.panel) return <PolicyPanel intent={prefs.preorders.panel}
    mark={prefs.markProfile} block={prefs.preorders.block}/>
  if (prefs.payments?.panel) return <PaymentsPanel key={prefs.payments.panel.key} intent={prefs.payments.panel.intent}
    mark={prefs.markProfile} block={prefs.payments.block}/>
  if (prefs.otp?.panel) return <Suspense fallback={<p role="status">Loading OTP settings…</p>}>
    <OtpPanel key={prefs.otp.panel.key} intent={prefs.otp.panel.intent} mark={prefs.markProfile} block={prefs.otp.block}/>
  </Suspense>
  if (prefs.profile) return <Suspense fallback={<p role="status">Loading company profile…</p>}>
    <Profile dirty={prefs.privateDirty} intent={prefs.profile} mark={prefs.markProfile} open={prefs.openProfile}/>
  </Suspense>
  return <>
    <SettingsForm section={section} prefs={prefs} preview={preview}/>
    {section === 'general' && prefs.load === 'ready' && <>
      <CompanyCard proposal={proposal} dirty={prefs.dirty || prefs.busy} receiptName={prefs.current.general.businessName}/>
      <MappingCard proposal={proposal}/>
    </>}
  </>
}

function SettingsEditor({section, prefs, select}: Props) {
  const preview = useBrandReview()
  const [proposal, propose] = useState<CompanyRequest>()
  return <main className="settings-scroll">
    <PrivateView/>
    <div className="settings-page" data-section={section}>
      <header className="settings-heading">
        <h1>Settings</h1>
        <SettingsRequest section={section} prefs={prefs} preview={preview} propose={propose}/>
      </header>
      <div className="settings-layout">
        <SettingsSections section={section} select={select} prefs={prefs}/>
        <div className="settings-stack">
          {prefs.pos?.active ? <Suspense fallback={<p role="status">Loading POS settings…</p>}>
            <PosSetup general={() => { propose({ outletSetup: true }); prefs.pos?.show(false) }}/>
          </Suspense> : <SettingsContent section={section} prefs={prefs} preview={preview} proposal={proposal}/>}
        </div>
      </div>
    </div>
  </main>
}

export function SettingsPage(props: Props) {
  if (!usePermission('admin')) return <p role="alert">Only the Owner can open Settings.</p>
  return <SettingsEditor key={props.section} {...props}/>
}
