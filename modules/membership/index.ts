// The local directory supplies confirmed individual records, including the
// primary's self-reference. Never infer a family relationship from a phone.
export type MemberRecord = Readonly<{
  card: string
  verifiedMobile?: string
  displayName?: string
  servicePreferences?: readonly string[]
  profileBps?: number
  status: 'active' | 'pending' | 'suspended' | 'inactive'
  revision: number
  primaryCard: string
  familyRevision: number
}>

export function cardId(value: string) {
  const match = /^NUARK-?([A-Z0-9]{6,8}|[A-F0-9]{16})$/i.exec(value.trim())
  if (match) return 'NUARK-' + match[1].toUpperCase()
}

type Directory = readonly MemberRecord[]
type Key = { method: 'id' | 'qr' | 'barcode' | 'mobile'; value: string }

function unique(rows: Directory, match: (row: MemberRecord) => boolean) {
  const results = rows.filter(match)
  return results.length === 1 ? results[0] : undefined
}

function confirmed(rows: Directory, row: MemberRecord) {
  return row.status === 'active' && row.card === cardId(row.card) &&
    Number.isSafeInteger(row.revision) && row.revision > 0 &&
    Number.isSafeInteger(row.familyRevision) && row.familyRevision > 0 &&
    !!row.verifiedMobile && /^\+[1-9]\d{7,14}$/.test(row.verifiedMobile) &&
    unique(rows, item => cardId(item.card) === row.card) === row &&
    unique(rows, item => item.verifiedMobile === row.verifiedMobile) === row
}

export function resolveMember(rows: Directory, key: Key) {
  const member = unique(rows, row => key.method === 'mobile'
    ? row.verifiedMobile === key.value : row.card === key.value)
  if (!member || !confirmed(rows, member)) return
  const primary = unique(rows, row => row.card === member.primaryCard)
  if (!primary || !confirmed(rows, primary) || primary.primaryCard !== primary.card ||
      primary.familyRevision !== member.familyRevision) return
  const wallet = member === primary ? 'primary' as const : 'family' as const
  return {
    // Only this projection may leave the service. Recompare both records before verification.
    view: { maskedCard: 'NUARK-•••' + member.card.slice(-3), wallet },
    evidence: [member, primary],
  }
}
