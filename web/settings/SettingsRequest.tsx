import { policyPrompt, policyMention } from '../../shared/preorders/prompt'
import { sandboxOwnerPrompt } from '../../shared/upiSandbox'
import { paymentSettingsPrompt, mentionsPaymentSettings } from '../../shared/paymentSettings/prompt'
import { profilePrompt } from '../../shared/profilePrompt'
import { mentionsOtpConfiguration, otpPrompt } from '../../shared/otpPrompt'
import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { companyRequest, type CompanyRequest } from './company/companyRequest'
import { requestedBranding } from '../../shared/brandingPrompt'
import type { LogoSlot } from '../../shared/branding'
import type { Section } from '../../shared/settings'
import { settingsPrompt, type SettingsProposal } from '../../shared/settingsPrompt'
import { Prompt } from '../Prompt'
import { useComposer } from '../PromptRoute'
import type { Preferences } from './useSettings'

export function useBrandReview() {
  const [receipt, select] = useState(false)
  const [upload, focus] = useState<{ slot: LogoSlot }>()
  return { receipt, select, upload, focus }
}

export type BrandReview = ReturnType<typeof useBrandReview>
type Props = { prefs: Preferences; section: Section; preview: BrandReview; propose: (draft: CompanyRequest) => void }

const examples = {
  general: 'Set default order type to Takeaway',
  receipt: 'Set receipt footer to Thank you',
  branding: 'Preview thermal receipt',
}

function apply({ prefs, preview }: Props, request: SettingsProposal) {
  const { change, values } = prefs
  if (request.action === 'open') return
  if (request.task === 'general') return change('general', { ...values.general, ...request.changes })
  if (request.task === 'receipt') return change('receipt', { ...values.receipt, ...request.changes })
  if (request.action === 'preview') return preview.select(request.receipt)
  if (request.action === 'uploadLogo') return preview.focus({ slot: request.slot })
  change('branding', { ...values.branding, [request.slot]: 'none' })
}

function mergeable(section: string, prefs: Preferences) {
  return (section === 'details' || section === 'contacts') && section === prefs.profile?.section
}

function proposeOtp({ section, prefs }: Props, text: string) {
  const intent = otpPrompt(text)
  if (!intent || !prefs.otp || section !== 'general' || prefs.dirty || prefs.privateDirty) return false
  prefs.openProfile(undefined)
  prefs.payments?.open()
  prefs.otp.open(intent)
  return true
}

function proposePayments({ section, prefs }: Props, text: string) {
  const intent = sandboxOwnerPrompt(text) ? { action: 'open' as const } : paymentSettingsPrompt(text)
  if (!intent || !prefs.payments || section !== 'general' || prefs.dirty || prefs.privateDirty) return false
  prefs.openProfile(undefined)
  prefs.otp?.open()
  prefs.payments.open(intent)
  return true
}

function proposePreference(props: Props, value: string) {
  const { prefs, section } = props
  const company = section === 'general' && companyRequest(value)
  const request = settingsPrompt(value)
  const preset = section === 'branding' && requestedBranding(value)
  if (section === 'general' && request?.action === 'open' && request.panel === 'pos') {
    if (prefs.dirty || !prefs.pos) return false
    prefs.discard()
    prefs.pos.show(true)
    return true
  }
  if (!company && request?.task !== section && !preset) return false
  prefs.otp?.open()
  prefs.payments?.open()
  prefs.openProfile(undefined)
  prefs.pos?.show(false)
  if (company) props.propose(company)
  else if (request?.task === section) apply(props, request)
  else if (preset) prefs.change('branding', { ...prefs.values.branding, ...preset })
  return true
}

function proposePolicy({ section, prefs }: Props, value: string) {
  const intent = policyPrompt(value)
  if (!intent || section !== 'general' || !prefs.preorders || prefs.dirty ||
    (prefs.privateDirty && !prefs.preorders.panel)) return false
  prefs.openProfile(undefined)
  prefs.payments?.open()
  prefs.otp?.open()
  prefs.preorders.open(intent)
  return true
}

function privateRequest(props: Props, value: string) {
  if (policyMention(value)) return proposePolicy(props, value)
  const { prefs } = props
  if (prefs.preorders?.panel && !prefs.privateDirty) prefs.preorders.open()
  if (sandboxOwnerPrompt(value) || paymentSettingsPrompt(value) || mentionsPaymentSettings(value)) {
    return proposePayments(props, value)
  }
  if (mentionsOtpConfiguration(value)) return proposeOtp(props, value)
}

function useSubmission(props: Props) {
  const [text, edit] = useState('')
  const [invalid, warn] = useState(false)
  function submit(value: string) {
    const { prefs, section } = props
    if (prefs.busy) return
    const accepted = privateRequest(props, value)
    if (accepted !== undefined) {
      edit('')
      if (accepted) prefs.pos?.show(false)
      return warn(!accepted)
    }
    const intent = section === 'general' && profilePrompt(value)
    if (intent && !prefs.dirty && (!prefs.privateDirty || mergeable(intent.section, prefs))) {
      warn(false)
      prefs.otp?.open()
      prefs.payments?.open()
      prefs.pos?.show(false)
      return prefs.openProfile(intent)
    }
    warn(!!intent || prefs.privateDirty || !proposePreference(props, value))
  }
  return { value: text, change: (value: string) => { warn(false); edit(value) }, invalid, submit }
}

export function SettingsRequest(props: Props) {
  const { section, prefs } = props
  const [visible, show] = useComposer(section)
  const { invalid, ...input } = useSubmission(props)
  if (section === 'ai' || prefs.load !== 'ready') return null
  const example = prefs.pos?.active ? 'Open POS settings' : prefs.preorders?.panel ? 'Show pre-order settings for my outlet' : prefs.payments?.panel ? 'Open payment settings' : prefs.otp?.panel ? 'Configure OTP gateway' : examples[section]
  return <>
    <button className="order-toggle" aria-expanded={visible} onClick={() => show(!visible)}>
      <Sparkles size={17}/>Settings prompt
    </button>
    {visible && <div className="order-ai">
      <Prompt task={section} label="Settings instructions" busy={prefs.busy} placeholder={example}
        {...input} action="Preview"/>
      {invalid ? <p role="alert">{prefs.privateDirty || prefs.dirty ? 'Finish or cancel this draft first.' : `Try “${example}” in this section.`}</p>
        : prefs.pos?.active ? <p>Review the outlet below. Only the Owner can confirm an assignment.</p>
        : <p>Review the draft below. Company details require a separate confirmation.</p>}
    </div>}
  </>
}
