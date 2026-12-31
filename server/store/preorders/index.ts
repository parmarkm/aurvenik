import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { DirectoryError } from '../../../shared/directory'
import {
  actions, effective, normalizePolicy, policyApproval, policyDraft, type PolicyDraft, type PolicyView,
} from '../../../shared/preorders'
import { changes } from '../../../shared/preorders/review'
import type { PreorderSettings } from '../../ports/preorders'
import { write } from '../activity/context'
import { checkSession, decidePreorderAction, view } from './access'
import { append } from './rows'

export { createPolicyHistory, createPublicationLog } from './rows'
export { decidePreorderAction, deny } from './access'

function stale(): never {
  throw new DirectoryError('Pre-order settings changed. Reload and review the current version.', 409)
}

function assess(current: PolicyView, actor: string, draft: PolicyDraft, open?: number) {
  if (draft.revision !== current.revision || draft.companyId !== current.companyId ||
    draft.outletId !== current.outletId || draft.directoryRevision !== current.directoryRevision) stale()
  const { accounts } = current
  for (const item of draft.policy.assigned) {
    if (item.role === 'admin' || !accounts.some(a => a.role === item.role && a.username === item.username)) stale()
  }
  const gaps = actions.filter(key => !accounts.some(account => effective(draft.policy, account).includes(key)))
  const diff = changes(current.policy, draft.policy)
  const proof = createHash('sha256').update(JSON.stringify([actor, draft, accounts, gaps, open])).digest('hex')
  return { proof, gaps, open, changes: diff }
}

export function preorderSettingsStore(db: PgliteDatabase, clock: () => Date, enabled = false,
  count?: (tx: Pick<PgliteDatabase, 'select'>, company: string, outlet: string) => Promise<number>): PreorderSettings {
  return {
    read: user => db.transaction(tx => view(tx, user, enabled)),
    access: user => db.transaction(tx => decidePreorderAction(tx, user)),
    review: (input, user) => db.transaction(async tx => {
      const current = await view(tx, user, enabled)
      const parsed = policyDraft.safeParse(input)
      if (!parsed.success) throw new DirectoryError('Review the roles, assignments and reason.', 400)
      return assess(current, user.username, parsed.data, await count?.(tx, current.companyId, current.outletId))
    }),
    save: (input, user) => write(db, async tx => {
      const current = await view(tx, user, enabled)
      const parsed = policyApproval.safeParse(input)
      if (!parsed.success) throw new DirectoryError('Review the proposed settings first.', 400)
      const { proof, ...draft } = parsed.data
      const prior = current.history.find(row => row.id === draft.id)
      const policy = normalizePolicy(draft.policy)
      if (prior) {
        const { actor, at, before, ...saved } = prior
        if (actor !== user.username || !at || !before || !isDeepStrictEqual(saved, { ...parsed.data, policy })) stale()
        return { ...current, history: current.history.slice(0, prior.revision + 1), revision: prior.revision + 1, policy }
      }
      const review = assess(current, user.username, draft, await count?.(tx, current.companyId, current.outletId))
      if (proof !== review.proof) stale()
      if (current.revision && !review.changes.length) return current
      const entry = { ...parsed.data, actor: user.username, before: current.policy, policy, at: clock().toISOString() }
      await append(tx, entry)
      checkSession(user)
      return { ...current, policy, revision: current.revision + 1, history: [...current.history, entry] }
    }),
  }
}
