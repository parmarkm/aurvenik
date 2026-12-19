import type { ProfileRecord } from '../profile'
import { registrationOn, type Registration } from '../registration'
import type { Site } from '../site'
import { termStatus } from './directors'

export function expiry(through: string | undefined, today: string, days = 60) {
  if (!through) return 'No expiry recorded'
  const remaining = (Date.parse(through) - Date.parse(today)) / 86_400_000
  if (remaining < 0) return 'Expired'
  if (remaining <= days) return 'Due for renewal'
  return 'Later'
}

export function matchingSites(sites: Site[], filter?: string) {
  if (!filter) return sites
  if (filter === 'bakery' || filter === 'cafe') return sites.filter(s => s.activities.includes(filter))
  return sites.filter(s => s.code === filter)
}

export function reviewGaps(records: ProfileRecord[], sites: Site[], periods: Registration[], today: string) {
  const info = records.find(r => r.section === 'details')?.values
  const contacts = records.find(r => r.section === 'contacts')?.values
  const gaps: string[] = []
  if (!info?.cin) gaps.push('CIN')
  if (!info?.pan) gaps.push('Company PAN')
  if (!info?.tan) gaps.push('TAN applicability and number')
  if (!info?.incorporationDate) gaps.push('Incorporation date')
  if (!contacts?.registeredStreet || !contacts.registeredPin) gaps.push('Registered office address and PIN')
  const serving = records.filter(r => r.section === 'directors' && termStatus(r.values, today) === 'Current')
  if (!serving.length) gaps.push('Current director details')
  if (!serving.some(r => r.values.signatory === 'yes')) gaps.push('Current signing authority')
  if (!sites.length) gaps.push('Operating sites and GST review')
  for (const site of sites) {
    const status = registrationOn(periods, site.id, today)
    if (!status) gaps.push(site.code + ' · GST status on this date')
    if (info?.pan && status?.gstin && info.pan !== status.gstin.slice(2, 12)) gaps.push(site.code + ' · Check PAN against GSTIN')
  }
  if (!records.some(r => r.section === 'licences' && r.values.kind === 'FSSAI')) gaps.push('FSSAI coverage review')
  return gaps
}
