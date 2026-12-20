import type { ActivityPage } from '../../../shared/activity'
import { accounts, type Books } from '../../../shared/books'
import { periods } from '../../../shared/books/periods'
import { trialBalance } from '../../../shared/books/trial'
import type { Directory } from '../../../shared/directory'
import type { ProfileSnapshot } from '../../../shared/profile'
import type { Registration } from '../../../shared/registration'
import type { Site } from '../../../shared/site'
import { states, activityNames } from '../../../shared/siteOptions'
import type { Settings } from '../../../shared/settings'
import { staffRoleLabels } from '../../../shared/staff'
import { asOf, evidence, inr } from './evidence'

function balance(paise: bigint) {
  if (!paise) return inr(0)
  return paise < 0n ? 'credit ' + inr(-paise) : 'debit ' + inr(paise)
}

export function books(data: Books) {
  const source = 'Practice books · revision ' + data.revision
  if (!data.company) return evidence(source, 'Set up the legal company before using practice books.', [])
  const latest = periods(data.entries).at(-1)
  const trial = trialBalance(data, latest?.start ?? 'opening')
  const scope = latest ? latest.start + ' to ' + latest.end : 'opening balances'
  const count = accounts(data.entries).length
  if (!trial) return evidence(source, 'No matching period.', [])
  return evidence(source + ' · ' + scope,
    count + ' accounts · closing debits ' + inr(trial.total.endDebit) + ' · closing credits ' + inr(trial.total.endCredit),
    trial.rows.map(row => row.code + ' ' + row.name + ' · ' + balance(row.end)))
}

export function company({ company, records, revision }: ProfileSnapshot) {
  const sections = [...new Set(records.map(row => row.section))]
  return evidence('Company profile · revision ' + revision, company?.legalName ?? 'No legal company yet.',
    sections.map(name => name + ' · ' + records.filter(row => row.section === name).length + ' saved records'))
}

export function staff({ accounts }: Directory) {
  const active = accounts.filter(row => row.active)
  const roles = [...new Set(active.map(row => row.role))]
  return evidence('Staff directory', active.length + ' active accounts · ' + (accounts.length - active.length) + ' inactive',
    roles.map(role => staffRoleLabels[role] + ' · ' + active.filter(row => row.role === role).length + ' active'))
}

export function activity({ events, more }: ActivityPage) {
  return evidence('Activity log · most recent page', events.length + ' recent events' + (more ? ' · earlier records available' : ''),
    events.map(row => '#' + row.number + ' · ' + asOf(row.at) + ' · ' + row.action))
}

const configured = (value?: string) => value ? 'set' : 'unset'

export function general(data: Settings['general']) {
  return evidence('General settings', data.businessName + ' · default service ' + data.defaultService,
    ['Address ' + configured(data.address), 'Phone ' + configured(data.phone)])
}

export function branding(data: Settings['branding']) {
  return evidence('Branding settings', data.template + ' template · ' + data.font + ' font',
    ['Primary logo ' + (data.primaryLogo === 'none' ? 'off' : 'on'), 'Secondary logo ' + (data.secondaryLogo === 'none' ? 'off' : 'on')])
}

export function receipt(data: Settings['receipt']) {
  return evidence('Receipt settings', data.showContact ? 'Contact details shown' : 'Contact details hidden', ['Footer ' + configured(data.footer)])
}

export function ai(data: Settings['ai']) {
  return evidence('AI settings', data.enabled ? 'Model enabled' : 'Model disabled',
    ['Model ' + configured(data.model), 'API key ' + (data.requiresKey ? 'required' : 'requirement unconfirmed or none')])
}

export function sites(rows: Site[]) {
  const count = new Set(rows.map(row => row.stateCode)).size
  return evidence('Company sites', rows.length + ' sites · ' + count + ' states or union territories',
    rows.map(row => states[row.stateCode] + ' · ' + row.activities.map(key => activityNames[key]).join(', ')))
}

export function registrations(rows: Registration[]) {
  const registered = rows.filter(row => row.status === 'registered').length
  return evidence('Recorded GST registration periods · all dates',
    registered + ' registered periods · ' + (rows.length - registered) + ' unregistered periods',
    rows.map(row => row.from + ' to ' + row.through + ' · ' + row.status))
}
