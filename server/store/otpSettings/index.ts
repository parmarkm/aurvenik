import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { otpChangeSchema, OtpSettingsError, type OtpChange, type OtpView } from '../../../shared/otpSettings'
import type { StaffIdentity } from '../../../shared/staff'
import type { OtpRuntime, OtpSecrets, OtpSettingsStore } from '../../ports/otpSettings'
import { write } from '../activity/context'
import { authorize, checkSession } from './access'
import { current, record, review, type Configuration, type Writer } from './rows'

export { initializeOtpSettings } from './rows'

type Rotation = { provisional?: string; retired?: string }

async function resolve({ slot, revision, url }: Configuration, secrets: OtpSecrets): Promise<OtpRuntime> {
  if (!slot) return { revision, enabled: false, url: '' }
  const token = await secrets.read(url, slot).catch(() => undefined)
  return { revision, enabled: true, url, ...(token && { token }) }
}

function redact({ revision, enabled, url, token }: OtpRuntime): OtpView {
  return { revision, enabled, url, hasToken: !!token }
}

async function prepare(row: Configuration, input: OtpChange, secrets: OtpSecrets, rotation: Rotation) {
  const revision = row.revision + 1
  if (!input.enabled) return { revision, url: '', slot: null }
  const { url, token } = input
  if (!token) {
    if (!row.slot || url !== row.url) throw new OtpSettingsError('Enter a new token for this gateway.')
    return { revision, url, slot: row.slot }
  }
  rotation.provisional = await secrets.save(url, token)
  return { revision, url, slot: rotation.provisional }
}

async function approve(
  tx: Writer, secrets: OtpSecrets, input: OtpChange, user: StaffIdentity, rotation: Rotation,
): Promise<OtpView> {
  await authorize(tx, user)
  const { row, replay } = await review(tx, input, user.username)
  checkSession()
  if (replay) {
    const result = await resolve(row, secrets)
    checkSession()
    return redact(result)
  }
  const next = await prepare(row, input, secrets, rotation)
  const result = await resolve(next, secrets)
  if (input.enabled && (!result.token || (input.token && result.token !== input.token))) {
    throw new OtpSettingsError('The gateway token is unavailable. Enter it again.', 503)
  }
  if (row.slot && row.slot !== next.slot) rotation.retired = row.slot
  await record(tx, input, user.username, next)
  checkSession()
  return redact(result)
}

// Slots are immutable. Even on an uncertain commit, never delete the live credential.
async function removeUnused(db: PgliteDatabase, secrets: OtpSecrets, slot?: string) {
  if (!slot) return
  try {
    if ((await current(db)).slot !== slot) await secrets.remove(slot)
  } catch {
    // A file cleanup failure cannot undo a committed change or reactivate an old slot.
  }
}

async function save(db: PgliteDatabase, secrets: OtpSecrets, input: OtpChange, user: StaffIdentity) {
  const parsed = otpChangeSchema.safeParse(input)
  if (!parsed.success) throw new OtpSettingsError('Check the OTP gateway and credentials.')
  const rotation: Rotation = {}
  let result: OtpView
  try {
    result = await write(db, tx => approve(tx, secrets, parsed.data, user, rotation))
  } catch (error) {
    await removeUnused(db, secrets, rotation.provisional)
    if (error instanceof OtpSettingsError) throw error
    throw new OtpSettingsError('Could not confirm the OTP gateway change. Retry this approval.', 503)
  }
  await removeUnused(db, secrets, rotation.retired)
  checkSession()
  return result
}

export function otpSettingsStore(db: PgliteDatabase, secrets: OtpSecrets): OtpSettingsStore {
  return {
    current: () => db.transaction(async tx => resolve(await current(tx), secrets), { accessMode: 'read only' }),
    save: (input, user) => save(db, secrets, input, user),
  }
}
