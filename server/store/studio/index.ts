import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { StaffIdentity } from '../../../shared/staff'
import type { StudioService } from '../../ports/studio'
import { createAssets } from './assets'
import { snapshot } from './book'
import { save } from './commands'
import { file } from './evidence'
import { Previews } from './preview'
import { createEvents, effectAt } from './rows'
import { authorize, denied, readOnly, type Clock, type Reader } from './scope'
import { createSources, readReference } from './sources'

export { activeTrial } from './trials'
export { hasTrial } from './rows'

export async function initializeStudio(db: PgliteDatabase) {
  await db.execute(createEvents)
  await db.execute(createAssets)
  await db.execute(createSources)
}

async function reference(tx: Reader, id: string, user: StaffIdentity) {
  const site = await authorize(tx, user)
  const card = (await effectAt(tx, site.id, id))?.reference
  if (!card) denied()
  return readReference(tx, site.id, card)
}

export function studioStore(db: PgliteDatabase, clock: Clock): StudioService {
  const previews = new Previews(db, clock)
  return {
    read: (siteId, user) => db.transaction(tx => snapshot(tx, user, siteId, clock()), readOnly),
    preview: (file, siteId, user) => previews.preview(file, siteId, user),
    cancel: (token, user) => previews.cancel(token, user),
    save: (input, user) => save(db, clock, previews, input, user),
    reference: (id, user) => db.transaction(tx => reference(tx, id, user), readOnly),
    file: (id, user) => db.transaction(tx => file(tx, id, user), readOnly),
  }
}
